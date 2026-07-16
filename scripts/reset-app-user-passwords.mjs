/**
 * بازنشانی رمز همه کاربران app_users به مقدار پیش‌فرض (برای بازیابی دسترسی تست)
 *
 *   admin  → admin
 *   سایر   → کد پرسنلی (یا 123456)
 *
 *   npm run db:reset-passwords
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import { hashPassword } from './lib/password-auth.mjs';
import { defaultPasswordForAppUser } from './lib/bootstrap-admin.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadEnv() {
  const envPath = path.join(ROOT, '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i <= 0) continue;
    const k = t.slice(0, i).trim();
    let v = t.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (!process.env[k]) process.env[k] = v;
  }
}

async function main() {
  loadEnv();
  const client = new pg.Client({
    host: process.env.POSTGRES_HOST || '127.0.0.1',
    port: +(process.env.POSTGRES_PORT || 5432),
    database: process.env.POSTGRES_DB || 'newray',
    user: process.env.POSTGRES_USER || 'postgres',
    password: process.env.POSTGRES_PASSWORD,
  });
  await client.connect();
  try {
    const { rows } = await client.query(`
      SELECT u.id, u.username, p.personnel_code
      FROM app_users u
      LEFT JOIN personnel p ON p.id = u.personnel_id
      ORDER BY u.username
    `);
    for (const row of rows) {
      const plain = defaultPasswordForAppUser({
        username: row.username,
        personnel_code: row.personnel_code,
      });
      const passwordHash = await hashPassword(plain);
      await client.query(
        `UPDATE app_users SET password_hash = $1, password = NULL, is_default_password = true WHERE id = $2`,
        [passwordHash, row.id],
      );
      console.log(`  ${row.username} → رمز: "${plain}"`);
    }
    console.log(`\n${rows.length} کاربر بازنشانی شد. پس از ورود، تغییر رمز (حداقل ۸ کاراکتر) الزامی است.`);
  } finally {
    await client.end();
  }
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
