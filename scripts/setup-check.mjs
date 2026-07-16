#!/usr/bin/env node
/**
 * Setup Helper — راه‌اندازی اولیه NewRay
 *
 * این اسکریپت بررسی می‌کند که آیا .env.local وجود دارد و اگر نه،
 * آن را از .env.local.example کپی می‌کند و مقادیر ضروری را بررسی می‌کند.
 *
 * Usage: node scripts/setup-check.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const ENV_LOCAL = path.join(ROOT, '.env.local');
const ENV_EXAMPLE = path.join(ROOT, '.env.local.example');

console.log('');
console.log('═══════════════════════════════════════════════════════════════');
console.log('  NewRay — Setup Check');
console.log('═══════════════════════════════════════════════════════════════');
console.log('');

// ۱. بررسی وجود .env.local
if (!fs.existsSync(ENV_LOCAL)) {
  console.log('  ⚠️  فایل .env.local وجود ندارد.');
  if (fs.existsSync(ENV_EXAMPLE)) {
    console.log('  📝 کپی از .env.local.example...');
    fs.copyFileSync(ENV_EXAMPLE, ENV_LOCAL);
    console.log('  ✅ .env.local ساخته شد.');
    console.log('');
    console.log('  ⚠️  مهم: فایل .env.local را باز کنید و POSTGRES_PASSWORD را');
    console.log('     با پسورد واقعی PostgreSQL خودتان تغییر دهید.');
    console.log('');
  } else {
    console.log('  ❌ .env.local.example هم وجود ندارد!');
    process.exit(1);
  }
} else {
  console.log('  ✅ .env.local وجود دارد.');
}

// ۲. خواندن .env.local
const envContent = fs.readFileSync(ENV_LOCAL, 'utf8');
const env = {};
for (const line of envContent.split('\n')) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) continue;
  const i = trimmed.indexOf('=');
  if (i <= 0) continue;
  const key = trimmed.slice(0, i).trim();
  let val = trimmed.slice(i + 1).trim();
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    val = val.slice(1, -1);
  }
  env[key] = val;
}

// ۳. بررسی مقادیر ضروری
console.log('  📋 بررسی پیکربندی:');
console.log('');

const checks = [
  { key: 'POSTGRES_PASSWORD', required: true, hint: 'پسورد کاربر postgres' },
  { key: 'POSTGRES_HOST', required: false, default: '127.0.0.1' },
  { key: 'POSTGRES_PORT', required: false, default: '5432' },
  { key: 'POSTGRES_DB', required: false, default: 'newray' },
  { key: 'API_POSTGRES_USER', required: false, default: 'postgres' },
  { key: 'API_POSTGRES_PASSWORD', required: true, hint: 'پسورد نقش API' },
  { key: 'LOCAL_API_KEY', required: true, hint: 'کلید API (حداقل ۶۰ کاراکتر)' },
  { key: 'LOCAL_API_JWT_SECRET', required: true, hint: 'راز JWT (حداقل ۱۶ کاراکتر)' },
  { key: 'VITE_API_URL', required: true, hint: 'آدرس فرانت' },
  { key: 'VITE_API_KEY', required: true, hint: 'کلید API فرانت (همان LOCAL_API_KEY)' },
];

let allGood = true;
const warnings = [];

for (const check of checks) {
  const value = env[check.key];
  if (!value || value.startsWith('your-') || value.startsWith('change-me')) {
    if (check.required) {
      console.log(`  ❌ ${check.key}: تنظیم نشده یا placeholder است`);
      if (check.hint) console.log(`     ${check.hint}`);
      allGood = false;
    } else {
      console.log(`  ⚠️  ${check.key}: پیش‌فرض (${check.default})`);
    }
  } else {
    // نمایش مقدار (با mask کردن پسوردها)
    const display = check.key.includes('PASSWORD') || check.key.includes('SECRET') || check.key.includes('KEY')
      ? value.slice(0, 4) + '***' + value.slice(-4)
      : value;
    console.log(`  ✅ ${check.key}: ${display}`);
  }
}

// ۴. بررسی تطابق LOCAL_API_KEY و VITE_API_KEY
if (env.LOCAL_API_KEY && env.VITE_API_KEY && env.LOCAL_API_KEY !== env.VITE_API_KEY) {
  console.log('');
  console.log('  ⚠️  هشدار: LOCAL_API_KEY و VITE_API_KEY یکسان نیستند!');
  console.log('     این باعث می‌شود فرانت نتواند به API وصل شود.');
  warnings.push('LOCAL_API_KEY !== VITE_API_KEY');
}

// ۵. بررسی VITE_SUPABASE_URL (legacy)
if (!env.VITE_SUPABASE_URL && env.VITE_API_URL) {
  console.log('');
  console.log('  ⚠️  هشدار: VITE_SUPABASE_URL تنظیم نشده.');
  console.log('     برخی بخش‌های کد قدیمی هنوز آن را نیاز دارند.');
  console.log('     پیشنهاد: VITE_SUPABASE_URL = VITE_API_URL');
  warnings.push('VITE_SUPABASE_URL missing');
}

// ۶. بررسی اتصال به PostgreSQL
console.log('');
console.log('  📊 بررسی اتصال به PostgreSQL...');

const pgUser = env.API_POSTGRES_USER || 'postgres';
const pgPassword = env.API_POSTGRES_PASSWORD || env.POSTGRES_PASSWORD || '';
const pgHost = env.POSTGRES_HOST || '127.0.0.1';
const pgPort = env.POSTGRES_PORT || '5432';
const pgDb = env.POSTGRES_DB || 'newray';

if (!pgPassword) {
  console.log('  ❌ پسورد PostgreSQL تنظیم نشده!');
  console.log('     لطفاً POSTGRES_PASSWORD را در .env.local تنظیم کنید.');
  process.exit(1);
}

// تلاش برای اتصال با psql
try {
  const envStr = `PGPASSWORD="${pgPassword}"`;
  const cmd = `${envStr} psql -h ${pgHost} -p ${pgPort} -U ${pgUser} -d ${pgDb} -c "SELECT 1" -t -q 2>&1`;
  const result = execSync(cmd, { encoding: 'utf8', timeout: 5000, stdio: ['pipe', 'pipe', 'pipe'] });
  if (result.trim() === '1') {
    console.log('  ✅ اتصال به PostgreSQL موفق بود!');
  } else {
    console.log('  ⚠️  اتصال به PostgreSQL: ' + result.trim().slice(0, 100));
    warnings.push('PostgreSQL connection issue');
  }
} catch (e) {
  const err = e.stderr || e.stdout || e.message;
  console.log('  ❌ اتصال به PostgreSQL ناموفق بود:');
  console.log('     ' + String(err).split('\n')[0]);
  console.log('');
  console.log('  راه‌حل‌های ممکن:');
  console.log('     ۱. مطمئن شوید PostgreSQL در حال اجراست');
  console.log('     ۲. مطمئن شوید POSTGRES_PASSWORD درست است');
  console.log('     ۳. مطمئن شوید دیتابیس newray وجود دارد:');
  console.log('        createdb newray  (یا از psql)');
  console.log('     ۴. اگر نقش newray_app استفاده می‌کنید، ابتدا اجرا کنید:');
  console.log('        npm run db:setup-app-role');
  process.exit(1);
}

// ۷. بررسی وجود جداول
console.log('');
console.log('  📋 بررسی schema دیتابیس...');
try {
  const envStr = `PGPASSWORD="${pgPassword}"`;
  const cmd = `${envStr} psql -h ${pgHost} -p ${pgPort} -U ${pgUser} -d ${pgDb} -c "SELECT count(*) FROM information_schema.tables WHERE table_schema='public'" -t -q 2>&1`;
  const result = execSync(cmd, { encoding: 'utf8', timeout: 5000, stdio: ['pipe', 'pipe', 'pipe'] });
  const tableCount = parseInt(result.trim(), 10);
  if (tableCount > 50) {
    console.log(`  ✅ schema وجود دارد (${tableCount} جدول).`);
  } else if (tableCount > 0) {
    console.log(`  ⚠️  فقط ${tableCount} جدول یافت شد — ممکن است schema ناقص باشد.`);
    console.log('     برای ساخت schema کامل: npm run db:setup');
  } else {
    console.log('  ❌ دیتابیس خالی است!');
    console.log('  برای ساخت schema: npm run db:setup');
    console.log('  سپس: npm run db:seed-admin');
  }
} catch (e) {
  console.log('  ⚠️  بررسی schema ناموفق بود (دستور psql در دسترس نیست).');
}

// ۸. بررسی admin
console.log('');
console.log('  👤 بررسی کاربر admin...');
try {
  const envStr = `PGPASSWORD="${pgPassword}"`;
  const cmd = `${envStr} psql -h ${pgHost} -p ${pgPort} -U ${pgUser} -d ${pgDb} -c "SELECT count(*) FROM app_users WHERE username='admin'" -t -q 2>&1`;
  const result = execSync(cmd, { encoding: 'utf8', timeout: 5000, stdio: ['pipe', 'pipe', 'pipe'] });
  const adminCount = parseInt(result.trim(), 10);
  if (adminCount > 0) {
    console.log('  ✅ کاربر admin وجود دارد.');
  } else {
    console.log('  ⚠️  کاربر admin وجود ندارد.');
    console.log('  برای ساخت: npm run db:seed-admin');
  }
} catch (e) {
  console.log('  ⚠️  بررسی admin ناموفق بود (جدول app_users ممکن است وجود نداشته باشد).');
  console.log('  برای ساخت schema + admin: npm run db:setup && npm run db:seed-admin');
}

// ۹. خلاصه نهایی
console.log('');
console.log('═══════════════════════════════════════════════════════════════');
if (allGood && warnings.length === 0) {
  console.log('  ✅ همه چیز آماده است!');
  console.log('');
  console.log('  حالا می‌توانید اجرا کنید:');
  console.log('    npm run dev:stack');
  console.log('');
  console.log('  سپس مرورگر را روی http://127.0.0.1:5173 باز کنید.');
  console.log('  ورود: admin / admin');
} else if (warnings.length > 0) {
  console.log(`  ⚠️  ${warnings.length} هشدار وجود دارد.`);
  console.log('  ممکن است اجرا کار کند، ولی بهتر است رفع کنید.');
} else {
  console.log('  ❌ برخی موارد نیاز به تنظیم دارند.');
  console.log('  فایل .env.local را ویرایش کنید و دوباره اجرا کنید:');
  console.log('    node scripts/setup-check.mjs');
}
console.log('═══════════════════════════════════════════════════════════════');
console.log('');
