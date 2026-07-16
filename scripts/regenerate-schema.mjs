/**
 * تولید مجدد schema_full.sql از دیتابیس فعلی
 * این اسکریپت schema_full.sql را با واقعیت دیتابیس همگام می‌کند.
 *
 * استفاده:
 *   npm run db:regenerate-schema
 *
 * پس از اجرا، فایل supabase/schema_full.sql به‌روزرسانی می‌شود.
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
  console.log('🔗 متصل به دیتابیس:', process.env.POSTGRES_DB || 'newray');
  console.log('');

  // استفاده از pg_dump برای تولید schema
  const { execSync } = await import('child_process');

  const schemaPath = path.join(ROOT, 'supabase', 'schema_full.sql');
  const backupPath = path.join(ROOT, 'supabase', `schema_full.backup.${Date.now()}.sql`);

  // backup از فایل قدیمی
  if (fs.existsSync(schemaPath)) {
    fs.copyFileSync(schemaPath, backupPath);
    console.log(`📦 backup: ${path.basename(backupPath)}`);
  }

  // pg_dump با تنظیمات مناسب
  const pgDumpCmd = `pg_dump --schema-only --no-owner --no-privileges --schema=public ` +
    `-h ${process.env.POSTGRES_HOST || '127.0.0.1'} ` +
    `-p ${process.env.POSTGRES_PORT || 5432} ` +
    `-U ${process.env.POSTGRES_USER || 'postgres'} ` +
    `-d ${process.env.POSTGRES_DB || 'newray'}`;

  console.log('🔧 در حال تولید schema با pg_dump...');

  try {
    // Set PGPASSWORD environment variable
    const env = { ...process.env, PGPASSWORD: process.env.POSTGRES_PASSWORD };
    const output = execSync(pgDumpCmd, { env, encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 });

    // حذف خطوط psql meta-command
    const cleaned = output
      .split('\n')
      .filter((line) => !/^\s*\\/.test(line))
      .join('\n');

    fs.writeFileSync(schemaPath, cleaned);
    console.log(`✅ schema_full.sql به‌روزرسانی شد (${(cleaned.length / 1024).toFixed(1)} KB)`);
    console.log(`📍 مسیر: ${schemaPath}`);
    console.log('');
    console.log('🎉 تمام! schema_full.sql اکنون با دیتابیس همگام است.');
  } catch (e) {
    console.error('❌ خطا در pg_dump:', e.message);
    console.error('');
    console.error('ممکن است pg_dump نصب نباشد یا نسخه آن قدیمی باشد.');
    console.error('نصب: https://www.postgresql.org/download/');
    console.error('');
    console.error('به‌عنوان جایگزین، می‌توانید دستی اجرا کنید:');
    console.error(`  ${pgDumpCmd}`);
    process.exit(1);
  }

  await pool.end();
}

main();
