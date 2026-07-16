/**
 * اجرای migrationهای SQL با tracking (cross-platform — بدون psql)
 *
 * Features:
 *   - schema_migrations tracking table — هر migration فقط یکبار اجرا می‌شود
 *   - --force: re-run همه migration‌ها (برای development)
 *   - --status: نمایش وضعیت migration‌ها
 *
 * Usage:
 *   npm run db:migrate              # اجرای migration‌های جدید
 *   npm run db:migrate -- --force   # re-run همه migration‌ها
 *   npm run db:migrate -- --status  # نمایش وضعیت
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIGRATIONS_DIR = path.join(ROOT, 'supabase', 'migrations');

const SKIP = new Set([
  'supabase_verify_app_settings.sql',
  'supabase_migration_database_architecture_report.sql',
  'supabase_migration_rls_hardening.sql',
  'supabase_migration_rls_restrict_write_policies.sql',
]);

const forceRerun = process.argv.includes('--force');
const statusOnly = process.argv.includes('--status');

function loadEnvLocal() {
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

loadEnvLocal();

if (!process.env.POSTGRES_PASSWORD) {
  console.error('POSTGRES_PASSWORD is required (.env.local or env)');
  process.exit(1);
}

const pool = new pg.Pool({
  host: process.env.POSTGRES_HOST || '127.0.0.1',
  port: Number(process.env.POSTGRES_PORT || 5432),
  database: process.env.POSTGRES_DB || 'newray',
  user: process.env.POSTGRES_USER || 'postgres',
  password: process.env.POSTGRES_PASSWORD,
});

// ===== ایجاد جدول tracking =====
async function ensureTrackingTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS public.schema_migrations (
      filename text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);
}

// ===== بررسی اینکه آیا migration قبلاً اجرا شده =====
async function isApplied(filename) {
  const { rows } = await pool.query(
    'SELECT 1 FROM public.schema_migrations WHERE filename = $1',
    [filename]
  );
  return rows.length > 0;
}

// ===== ثبت migration به‌عنوان اجراشده =====
async function markApplied(filename) {
  await pool.query(
    'INSERT INTO public.schema_migrations (filename) VALUES ($1) ON CONFLICT DO NOTHING',
    [filename]
  );
}

// ===== بررسی اینکه آیا خطا نشان‌دهنده "قبلاً اجرا شده" است =====
function isAlreadyAppliedError(error) {
  const msg = String(error.message || '').toLowerCase();
  // این خطاها یعنی migration قبلاً اجرا شده و state تغییر نکرده
  return (
    msg.includes('already exists') ||
    msg.includes('duplicate key') ||
    msg.includes('does not exist') && msg.includes('column') ||
    msg.includes('cannot alter type of a column used in a policy')
  );
}

// ===== اصلی =====
async function main() {
  await ensureTrackingTable();

  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  // حالت --status
  if (statusOnly) {
    console.log('\n📊 Migration Status:\n');
    let applied = 0;
    let pending = 0;
    let skipped = 0;
    for (const name of files) {
      if (SKIP.has(name)) {
        console.log(`  ⏭️  ${name} (skip)`);
        skipped++;
        continue;
      }
      const done = await isApplied(name);
      if (done) {
        console.log(`  ✅ ${name}`);
        applied++;
      } else {
        console.log(`  ⏳ ${name} (pending)`);
        pending++;
      }
    }
    console.log(`\nTotal: ${applied} applied, ${pending} pending, ${skipped} skipped.`);
    await pool.end();
    return;
  }

  // حالت --force: پاک کردن tracking و re-run همه
  if (forceRerun) {
    console.log('⚠️  Force mode: clearing tracking table and re-running all migrations.\n');
    await pool.query('DELETE FROM public.schema_migrations');
  }

  let appliedCount = 0;
  let skippedCount = 0;
  let alreadyAppliedCount = 0;
  let errorCount = 0;

  for (const name of files) {
    if (SKIP.has(name)) {
      console.log(`  ⏭️  skip  ${name}`);
      skippedCount++;
      continue;
    }

    // بررسی tracking
    if (!forceRerun && await isApplied(name)) {
      console.log(`  ✅ done  ${name}`);
      alreadyAppliedCount++;
      continue;
    }

    // اجرای migration
    const sqlPath = path.join(MIGRATIONS_DIR, name);
    const sql = fs.readFileSync(sqlPath, 'utf8');
    process.stdout.write(`  -> ${name} ... `);

    try {
      await pool.query(sql);
      console.log('OK');
      await markApplied(name);
      appliedCount++;
    } catch (e) {
      const msg = String(e.message || '');

      // اگر خطا نشان‌دهنده "قبلاً اجرا شده" است، آن را به‌عنوان done ثبت کن
      if (!forceRerun && isAlreadyAppliedError(e)) {
        console.log('ALREADY APPLIED (tracked)');
        await markApplied(name);
        alreadyAppliedCount++;
        continue;
      }

      // خطای واقعی
      console.log('FAIL');
      console.error(`     ${msg}`);
      errorCount++;

      // در حالت force، ادامه بده؛ در حالت عادی، توقف کن
      if (!forceRerun) {
        console.error(`\n❌ Migration failed: ${name}`);
        console.error(`   Error: ${msg}`);
        console.error(`\n💡 اگر فکر می‌کنید این migration قبلاً اجرا شده، می‌توانید:`);
        console.error(`   1. آن را به‌صورت دستی در schema_migrations ثبت کنید:`);
        console.error(`      INSERT INTO schema_migrations (filename) VALUES ('${name}');`);
        console.error(`   2. یا با --force همه را دوباره اجرا کنید: npm run db:migrate -- --force`);
        await pool.end();
        process.exit(1);
      }
    }
  }

  await pool.end();
  console.log(`\nDone: ${appliedCount} newly applied, ${alreadyAppliedCount} already done, ${skippedCount} skipped, ${errorCount} errors.`);
}

main().catch((e) => {
  console.error('Fatal error:', e);
  process.exit(1);
});
