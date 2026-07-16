#!/usr/bin/env node
/**
 * Generate .env.local — ساخت خودکار فایل env
 *
 * این اسکریپت .env.local را با مقادیر پیش‌فرض کارآمد می‌سازد.
 * فقط کافیست پسورد postgres خود را پاس کنید.
 *
 * Usage:
 *   node scripts/generate-env.mjs                          (interactive)
 *   node scripts/generate-env.mjs --password=secret123     (non-interactive)
 *
 * Example (Windows PowerShell):
 *   node scripts/generate-env.mjs --password=Rahil1367@
 *
 * Example (Linux/macOS):
 *   node scripts/generate-env.mjs --password=Rahil1367@
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as readline from 'readline';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ENV_LOCAL = path.join(ROOT, '.env.local');

// Parse args
const args = process.argv.slice(2);
let password = '';
for (const arg of args) {
  if (arg.startsWith('--password=')) {
    password = arg.slice('--password='.length);
  }
}

// API key پیش‌فرض (طولانی)
const DEFAULT_API_KEY = 'local-dev-anon-key-000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000';
const DEFAULT_JWT_SECRET = 'newray-dev-jwt-secret-min16chars';

function generateEnvContent(pgPassword) {
  return `# NewRay-GLM_5.2 — پیکربندی محلی
# این فایل توسط scripts/generate-env.mjs ساخته شده.
# برای production مقادیر را تغییر دهید.

# --- PostgreSQL ---
POSTGRES_HOST=127.0.0.1
POSTGRES_PORT=5432
POSTGRES_DB=newray
POSTGRES_PASSWORD=${pgPassword}
POSTGRES_APP_PASSWORD=${pgPassword}

# نقش API — از postgres استفاده می‌کنیم (بدون نیاز به setup-app-role)
API_POSTGRES_USER=postgres
API_POSTGRES_PASSWORD=${pgPassword}

# --- API محلی ---
LOCAL_API_PORT=3000
LOCAL_API_KEY=${DEFAULT_API_KEY}
LOCAL_API_JWT_SECRET=${DEFAULT_JWT_SECRET}
LOCAL_API_REQUIRE_SESSION=true
LOCAL_API_CORS_ORIGIN=http://127.0.0.1:5173

# Pool و محدودیت‌ها
API_POOL_MAX=40
API_POOL_IDLE_MS=30000
API_POOL_CONNECT_MS=10000
LOCAL_API_MAX_LIMIT=1000
LOCAL_API_MAX_BODY_MB=15

# Rate limit
LOCAL_API_RATE_WINDOW_MS=60000
LOCAL_API_RATE_MAX=2000
LOCAL_API_AUTH_RATE_MAX=20

# Storage buckets مجاز
LOCAL_API_STORAGE_BUCKETS=avatars,inspection-media,documents,attachments,org-logos

# کش کوتاه‌مدت GET
LOCAL_API_QUERY_CACHE_MS=30000
LOCAL_API_CACHE_TABLES=equipment

# --- فرانت (Vite) ---
VITE_API_URL=http://127.0.0.1:5173
VITE_API_KEY=${DEFAULT_API_KEY}
VITE_SUPABASE_URL=http://127.0.0.1:5173
VITE_SUPABASE_ANON_KEY=${DEFAULT_API_KEY}
VITE_INTERNAL_NETWORK=true
VITE_BASE_URL=/

# --- تنظیمات رمز عبور ---
MIN_PASSWORD_LENGTH=8
`;
}

async function askPassword() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question('🔑 پسورد کاربر postgres را وارد کنید: ', (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function main() {
  console.log('');
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('  NewRay — تولید خودکار .env.local');
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('');

  // بررسی overwrite
  if (fs.existsSync(ENV_LOCAL)) {
    console.log('  ⚠️  فایل .env.local از قبل وجود دارد.');
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    const answer = await new Promise((resolve) => {
      rl.question('  بازنویسی شود؟ (y/N): ', (a) => {
        rl.close();
        resolve(a.trim().toLowerCase());
      });
    });
    if (answer !== 'y' && answer !== 'yes') {
      console.log('  ❌ عملیات لغو شد.');
      process.exit(0);
    }
  }

  // گرفتن پسورد
  if (!password) {
    password = await askPassword();
  }

  if (!password) {
    console.log('  ❌ پسورد خالی است!');
    process.exit(1);
  }

  if (password.length < 4) {
    console.log('  ⚠️  پسورد خیلی کوتاه است (حداقل ۴ کاراکتر).');
    process.exit(1);
  }

  // تولید فایل
  const content = generateEnvContent(password);
  fs.writeFileSync(ENV_LOCAL, content, 'utf8');

  console.log('');
  console.log('  ✅ فایل .env.local ساخته شد!');
  console.log('');
  console.log('  📋 خلاصه پیکربندی:');
  console.log(`     POSTGRES_HOST:     127.0.0.1`);
  console.log(`     POSTGRES_PORT:     5432`);
  console.log(`     POSTGRES_DB:       newray`);
  console.log(`     POSTGRES_PASSWORD: ${password.slice(0, 2)}***${password.slice(-2)}`);
  console.log(`     API_POSTGRES_USER: postgres`);
  console.log(`     LOCAL_API_PORT:    3000`);
  console.log(`     VITE_API_URL:      http://127.0.0.1:5173`);
  console.log('');
  console.log('  🚀 حالا می‌توانید اجرا کنید:');
  console.log('     npm run dev:stack');
  console.log('');
  console.log('  سپس مرورگر: http://127.0.0.1:5173');
  console.log('  ورود: admin / admin');
  console.log('');
  console.log('  📊 برای بررسی پیکربندی:');
  console.log('     node scripts/setup-check.mjs');
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('');
}

main().catch((e) => {
  console.error('Error:', e.message);
  process.exit(1);
});
