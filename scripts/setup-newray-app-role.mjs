/**
 * ایجاد/به‌روزرسانی نقش newray_app و تنظیم رمز (یک‌بار قبل از go-live)
 * Usage: node scripts/setup-newray-app-role.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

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

const adminPassword = process.env.POSTGRES_PASSWORD || '';
const appPassword = process.env.POSTGRES_APP_PASSWORD || adminPassword;

if (!adminPassword) {
  console.error('POSTGRES_PASSWORD is required in .env.local');
  process.exit(1);
}
if (!appPassword || appPassword.length < 8) {
  console.error('POSTGRES_APP_PASSWORD (or POSTGRES_PASSWORD) must be at least 8 characters');
  process.exit(1);
}

const pool = new pg.Pool({
  host: process.env.POSTGRES_HOST || '127.0.0.1',
  port: Number(process.env.POSTGRES_PORT || 5432),
  database: process.env.POSTGRES_DB || 'newray',
  user: 'postgres',
  password: adminPassword,
});

const migrationPath = path.join(ROOT, 'supabase/migrations/supabase_migration_least_privilege_role.sql');

try {
  const sql = fs.readFileSync(migrationPath, 'utf8');
  await pool.query(sql);
  const escaped = appPassword.replace(/'/g, "''");
  await pool.query(`ALTER ROLE newray_app WITH LOGIN PASSWORD '${escaped}'`);
  console.log('OK: role newray_app ready');
  console.log('Set in .env.local: POSTGRES_USER=newray_app');
  console.log('                 POSTGRES_PASSWORD=<POSTGRES_APP_PASSWORD value>');
} catch (e) {
  console.error('Failed:', e.message || e);
  process.exit(1);
} finally {
  await pool.end();
}
