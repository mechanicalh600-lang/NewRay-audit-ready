/**
 * راه‌اندازی دیتابیس از صفر روی سرور کارخانه.
 * ۱. کل اسکیمای کامل (supabase/schema_full.sql) را اجرا می‌کند.
 * ۲. سپس همه migration‌ها را اجرا می‌کند (RPC‌ها، RLS، ایندکس‌ها، ...).
 *
 *cross-platform (Windows/Linux) — فقط به Node و بستهٔ pg نیاز دارد، نه psql.
 *
 * استفاده:
 *   node scripts/setup-fresh-db.mjs            # روی POSTGRES_DB از .env.local
 *   POSTGRES_DB=newray node scripts/setup-fresh-db.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';
import pg from 'pg';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadEnv() {
  const envPath = path.join(ROOT, '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const i = line.indexOf('=');
    if (i <= 0) continue;
    const key = line.slice(0, i).trim();
    let val = line.slice(i + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[key]) process.env[key] = val;
  }
}

async function main() {
  loadEnv();
  const schemaPath = path.join(ROOT, 'supabase', 'schema_full.sql');
  if (!fs.existsSync(schemaPath)) {
    console.error('schema_full.sql یافت نشد:', schemaPath);
    process.exit(1);
  }
  const sql = fs.readFileSync(schemaPath, 'utf8')
    // حذف متادستورهای خط‌فرمان psql (مثل \restrict/\unrestrict در pg_dump 18) که node-pg نمی‌فهمد
    .split('\n')
    .filter((line) => !/^\s*\\/.test(line))
    .join('\n');

  const client = new pg.Client({
    host: process.env.POSTGRES_HOST || '127.0.0.1',
    port: +(process.env.POSTGRES_PORT || 5432),
    database: process.env.POSTGRES_DB || 'newray',
    user: process.env.POSTGRES_USER || 'postgres',
    password: process.env.POSTGRES_PASSWORD,
  });

  await client.connect();

  // 🔧 FIX: بررسی اینکه آیا دیتابیس از قبل schema دارد
  const { rows: existing } = await client.query(
    `SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'`
  );
  const hasExistingSchema = existing[0].n > 0;

  if (hasExistingSchema) {
    console.log(`⚠️  دیتابیس "${client.database}" از قبل ${existing[0].n} جدول دارد.`);
    console.log('   اسکیمای پایه اعمال نمی‌شود (برای حفظ داده‌ها).');
    console.log('   فقط migration‌ها اجرا می‌شوند.');
  } else {
    console.log(`اعمال اسکیمای کامل روی: ${client.database}@${client.host}:${client.port}`);
    try {
      await client.query(sql);
    } catch (err) {
      console.error('خطا در اعمال اسکیما:', err.message);
      await client.end();
      process.exit(1);
    }
  }

  const counts = await client.query(
    `select
       (select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE') as tables,
       (select count(*) from information_schema.views where table_schema='public') as views,
       (select count(*) from pg_indexes where schemaname='public') as indexes`
  );
  const c = counts.rows[0];
  console.log(`✅ اسکیمای پایه: ${c.tables} جدول، ${c.views} ویو، ${c.indexes} ایندکس ساخته شد.`);
  await client.end();

  // ===== اجرای migration‌ها برای تکمیل RPC‌ها و قابلیت‌های اضافه =====
  console.log('');
  console.log('📋 اجرای migration‌ها (RPC‌ها، ایندکس‌ها، RLS، ...)...');
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(ROOT, 'scripts', 'apply-all-migrations.mjs'), '--force'], {
      stdio: 'inherit',
      cwd: ROOT,
    });
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`apply-all-migrations exited with code ${code}`));
    });
    child.on('error', reject);
  });

  console.log('');
  console.log('✅ راه‌اندازی دیتابیس کامل شد.');
  console.log('گام بعدی: npm run db:seed-admin  (ساخت کاربر ادمین اولیه)');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
