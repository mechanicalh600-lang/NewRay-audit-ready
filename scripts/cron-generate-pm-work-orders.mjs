/**
 * Cron Job: تولید خودکار دستور کار PM
 *
 * این اسکریپت باید روزانه اجرا شود (مثلاً با Windows Task Scheduler یا cron).
 * بررسی می‌کند کدام برنامه‌های PM سررسید شده‌اند و برای آنها دستور کار می‌سازد.
 *
 * استفاده:
 *   node scripts/cron-generate-pm-work-orders.mjs
 *
 * یا با npm:
 *   npm run cron:pm
 *
 * یا در Task Scheduler:
 *   روزانه ساعت ۰۶:۰۰ صبح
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
  console.error('❌ POSTGRES_PASSWORD required');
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
  console.log('🕐 PM Automation Cron Job');
  console.log(`   Time: ${new Date().toISOString()}`);
  console.log('');

  // ۱. تولید دستور کار برای PM‌های سررسیدشده
  console.log('📋 Generating work orders for overdue PM plans...');
  const { data: result, error } = await pool.query(
    `SELECT * FROM public.generate_pm_work_orders($1)`,
    ['cron-pm-automation']
  );

  if (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }

  const parsed = typeof result[0]?.generate_pm_work_orders === 'string'
    ? JSON.parse(result[0].generate_pm_work_orders)
    : result[0]?.generate_pm_work_orders;

  console.log(`✅ Generated ${parsed?.generated_count || 0} work orders`);

  if (parsed?.errors && Array.isArray(parsed.errors) && parsed.errors.length > 0) {
    console.log(`⚠️  ${parsed.errors.length} errors:`);
    for (const err of parsed.errors) {
      console.log(`   - ${err}`);
    }
  }

  // ۲. دریافت لیست PM‌های سررسیدشده باقی‌مانده
  const { data: overdue } = await pool.query(`SELECT * FROM public.get_overdue_pm_plans()`);
  const overdueParsed = typeof overdue[0]?.get_overdue_pm_plans === 'string'
    ? JSON.parse(overdue[0].get_overdue_pm_plans)
    : overdue[0]?.get_overdue_pm_plans;

  if (overdueParsed && Array.isArray(overdueParsed) && overdueParsed.length > 0) {
    console.log(`⚠️  ${overdueParsed.length} PM plans still overdue (may need manual next_run_date update)`);
  }

  console.log('');
  console.log('✅ PM Automation completed');

  await pool.end();
}

main().catch((e) => {
  console.error('Fatal:', e);
  process.exit(1);
});
