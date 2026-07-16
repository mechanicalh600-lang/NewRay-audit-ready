/**
 * رفع فوری مشکلات schema — مستقیم از Node.js
 *
 * استفاده:
 *   node scripts/quick-fix-schema.mjs
 *
 * این اسکریپت:
 *   ۱) policyهای messages را drop می‌کند (الزامی قبل از تغییر نوع)
 *   ۲) messages.sender_id و receiver_id را به text تبدیل می‌کند (اگر uuid هستند)
 *   ۳) entity_id و entity_table را به cartable_items اضافه می‌کند
 *   ۴) جدول tracking_code_sequences و تابع safe می‌سازد
 *   ۵) policy مناسب messages را دوباره می‌سازد
 *
 * نیازی به psql نیست — فقط Node و pg.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadEnv() {
  const envPath = path.join(ROOT, '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const i = trimmed.indexOf('=');
    if (i <= 0) continue;
    const key = trimmed.slice(0, i).trim();
    let val = trimmed.slice(i + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnv();

if (!process.env.POSTGRES_PASSWORD) {
  console.error('❌ POSTGRES_PASSWORD در .env.local تنظیم نشده.');
  process.exit(1);
}

const pool = new pg.Pool({
  host: process.env.POSTGRES_HOST || '127.0.0.1',
  port: Number(process.env.POSTGRES_PORT || 5432),
  database: process.env.POSTGRES_DB || 'newray',
  user: process.env.POSTGRES_USER || 'postgres',
  password: process.env.POSTGRES_PASSWORD,
});

async function main() {
  const client = await pool.connect();
  try {
    console.log('🔗 متصل به دیتابیس:', process.env.POSTGRES_DB || 'newray');
    console.log('');

    // ۱) بررسی وضعیت فعلی
    console.log('📋 بررسی وضعیت فعلی...');
    const { rows: status } = await client.query(`
      SELECT table_name, column_name, data_type
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND ((table_name = 'messages' AND column_name IN ('sender_id', 'receiver_id'))
             OR (table_name = 'cartable_items' AND column_name IN ('entity_id', 'entity_table')))
      ORDER BY table_name, column_name
    `);
    for (const r of status) {
      console.log(`   ${r.table_name}.${r.column_name}: ${r.data_type}`);
    }
    console.log('');

    // ۲) بررسی policyهای موجود روی messages
    console.log('📋 policyهای موجود روی messages...');
    const { rows: policies } = await client.query(`
      SELECT policyname, cmd, roles
      FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'messages'
      ORDER BY policyname
    `);
    if (policies.length === 0) {
      console.log('   (هیچ policy وجود ندارد)');
    } else {
      for (const p of policies) {
        console.log(`   - ${p.policyname} (${p.cmd})`);
      }
    }
    console.log('');

    // ۳) drop همه policyهای messages (الزامی قبل از ALTER TYPE)
    if (policies.length > 0) {
      console.log('🔧 drop همه policyهای messages...');
      for (const p of policies) {
        await client.query(`DROP POLICY IF EXISTS ${p.policyname} ON public.messages;`);
        console.log(`   ✅ drop شد: ${p.policyname}`);
      }
      console.log('');
    }

    // ۴) حذف FKهای messages
    console.log('🔧 حذف Foreign Key‌های messages (اگر وجود دارند)...');
    await client.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'messages_receiver_id_fkey') THEN
          ALTER TABLE public.messages DROP CONSTRAINT messages_receiver_id_fkey;
          RAISE NOTICE 'messages_receiver_id_fkey حذف شد.';
        END IF;
        IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'messages_sender_id_fkey') THEN
          ALTER TABLE public.messages DROP CONSTRAINT messages_sender_id_fkey;
          RAISE NOTICE 'messages_sender_id_fkey حذف شد.';
        END IF;
      END $$;
    `);
    console.log('   ✅ انجام شد.');
    console.log('');

    // ۵) تبدیل messages.sender_id و receiver_id به text
    console.log('🔧 تبدیل messages.sender_id و receiver_id به text...');
    await client.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'messages' AND column_name = 'receiver_id'
            AND data_type = 'uuid'
        ) THEN
          ALTER TABLE public.messages ALTER COLUMN receiver_id TYPE text USING receiver_id::text;
          RAISE NOTICE 'receiver_id: uuid → text';
        END IF;
        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'messages' AND column_name = 'sender_id'
            AND data_type = 'uuid'
        ) THEN
          ALTER TABLE public.messages ALTER COLUMN sender_id TYPE text USING sender_id::text;
          RAISE NOTICE 'sender_id: uuid → text';
        END IF;
      END $$;
    `);
    console.log('   ✅ انجام شد.');
    console.log('');

    // ۶) اضافه کردن entity_id و entity_table به cartable_items
    console.log('🔧 افزودن entity_id و entity_table به cartable_items...');
    await client.query(`
      ALTER TABLE public.cartable_items ADD COLUMN IF NOT EXISTS entity_id text;
      ALTER TABLE public.cartable_items ADD COLUMN IF NOT EXISTS entity_table text;
      CREATE INDEX IF NOT EXISTS idx_cartable_items_entity
        ON public.cartable_items(entity_table, entity_id)
        WHERE entity_id IS NOT NULL;
    `);
    console.log('   ✅ انجام شد.');
    console.log('');

    // ۷) ایجاد tracking_code_sequences
    console.log('🔧 ایجاد جدول tracking_code_sequences...');
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.tracking_code_sequences (
        prefix text PRIMARY KEY,
        next_number integer NOT NULL DEFAULT 1
      );
    `);
    console.log('   ✅ انجام شد.');
    console.log('');

    // ۸) تابع get_next_tracking_code_safe
    console.log('🔧 ایجاد تابع get_next_tracking_code_safe...');
    await client.query(`
      CREATE OR REPLACE FUNCTION public.get_next_tracking_code_safe(prefix_input text)
      RETURNS text
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = public
      AS $$
      DECLARE
        next_num integer;
      BEGIN
        INSERT INTO public.tracking_code_sequences (prefix, next_number)
        VALUES (prefix_input, 1)
        ON CONFLICT (prefix)
        DO UPDATE SET next_number = public.tracking_code_sequences.next_number + 1
        RETURNING next_number INTO next_num;
        RETURN prefix_input || lpad(next_num::text, 4, '0');
      END;
      $$;
    `);
    try {
      await client.query(`GRANT EXECUTE ON FUNCTION public.get_next_tracking_code_safe(text) TO newray_app;`);
      console.log('   ✅ تابع ساخته شد و به newray_app اجازه داده شد.');
    } catch {
      console.log('   ✅ تابع ساخته شد (نقش newray_app وجود ندارد، GRANT نادیده گرفته شد).');
    }
    console.log('');

    // ۹) بازسازی policy مناسب messages (با text cast)
    console.log('🔧 اطمینان از وجود تابع app_current_user_is_admin()...');
    await client.query(`
      CREATE OR REPLACE FUNCTION public.app_current_user_is_admin()
      RETURNS boolean
      LANGUAGE sql
      STABLE
      AS $$
        SELECT current_setting('app.role', true) ILIKE ANY(ARRAY['admin', 'super admin', 'administrator', 'مدیر سیستم'])
      $$;
    `);
    try {
      await client.query(`GRANT EXECUTE ON FUNCTION public.app_current_user_is_admin() TO newray_app;`);
      console.log('   ✅ تابع app_current_user_is_admin() آماده است.');
    } catch {
      console.log('   ✅ تابع ساخته شد (نقش newray_app وجود ندارد).');
    }
    console.log('');

    console.log('🔧 بازسازی policy messages (با text cast)...');
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_policies
          WHERE schemaname = 'public' AND tablename = 'messages' AND policyname = 'messages_participant'
        ) THEN
          CREATE POLICY messages_participant ON public.messages
            FOR ALL TO newray_app
            USING (
              public.app_current_user_is_admin()
              OR sender_id::text = current_setting('app.user_id', true)
              OR (receiver_type = 'USER' AND receiver_id::text = current_setting('app.user_id', true))
              OR receiver_type = 'ALL'
              OR (receiver_type = 'GROUP' AND receiver_id::text = current_setting('app.role', true))
            )
            WITH CHECK (
              public.app_current_user_is_admin()
              OR sender_id::text = current_setting('app.user_id', true)
            );
        END IF;
      END $$;
    `);
    console.log('   ✅ policy messages_participant ساخته شد.');
    console.log('');

    // ۱۰) بررسی نهایی
    console.log('📋 بررسی نهایی...');
    const { rows: finalStatus } = await client.query(`
      SELECT table_name, column_name, data_type
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND ((table_name = 'messages' AND column_name IN ('sender_id', 'receiver_id'))
             OR (table_name = 'cartable_items' AND column_name IN ('entity_id', 'entity_table')))
      ORDER BY table_name, column_name
    `);
    for (const r of finalStatus) {
      const ok = r.data_type === 'text';
      console.log(`   ${ok ? '✅' : '❌'} ${r.table_name}.${r.column_name}: ${r.data_type}`);
    }
    console.log('');

    console.log('🎉 تمام! حالا سرور را restart کنید:');
    console.log('   npm run dev:stack');
  } catch (e) {
    console.error('❌ خطا:', e.message);
    if (e.detail) console.error('   جزئیات:', e.detail);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

main();
