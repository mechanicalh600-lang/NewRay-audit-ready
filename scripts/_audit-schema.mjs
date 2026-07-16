import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import { execSync } from 'child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const l of fs.readFileSync(path.join(ROOT, '.env.local'), 'utf8').split('\n')) {
  const i = l.indexOf('=');
  if (i > 0) {
    const k = l.slice(0, i).trim();
    let v = l.slice(i + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[k]) process.env[k] = v;
  }
}

const pool = new pg.Pool({
  host: process.env.POSTGRES_HOST || '127.0.0.1',
  port: +(process.env.POSTGRES_PORT || 5432),
  database: process.env.POSTGRES_DB || 'newray',
  user: process.env.POSTGRES_USER || 'postgres',
  password: process.env.POSTGRES_PASSWORD,
});

const t = await pool.query("select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE'");
const views = await pool.query("select table_name from information_schema.views where table_schema='public'");
const f = await pool.query("select routine_name from information_schema.routines where routine_schema='public'");
const dbTables = new Set([...t.rows.map(r => r.table_name), ...views.rows.map(r => r.table_name)]);
const dbFuncs = new Set(f.rows.map(r => r.routine_name));
await pool.end();

// استخراج ارجاع‌های .from('x') و .rpc('x') از کد (فقط فایل‌های ردیابی‌شده git)
const filesRaw = execSync('git ls-files "*.ts" "*.tsx"', { cwd: ROOT }).toString();
const files = filesRaw.split('\n').map(s => s.trim()).filter(Boolean);

const fromRe = /\.from\(\s*['"`]([a-zA-Z0-9_]+)['"`]\s*\)/g;
const rpcRe = /\.rpc\(\s*['"`]([a-zA-Z0-9_]+)['"`]/g;
const usedTables = new Map(); // name -> sample file
const usedRpcs = new Map();

for (const file of files) {
  let content;
  try { content = fs.readFileSync(path.join(ROOT, file), 'utf8'); } catch { continue; }
  let m;
  while ((m = fromRe.exec(content))) if (!usedTables.has(m[1])) usedTables.set(m[1], file);
  while ((m = rpcRe.exec(content))) if (!usedRpcs.has(m[1])) usedRpcs.set(m[1], file);
}

const missingTables = [...usedTables.entries()].filter(([n]) => !dbTables.has(n));
const missingRpcs = [...usedRpcs.entries()].filter(([n]) => !dbFuncs.has(n));

console.log('DB tables/views:', dbTables.size, '| DB functions:', dbFuncs.size);
console.log('Code references -> tables:', usedTables.size, '| rpcs:', usedRpcs.size);
console.log('\n=== MISSING TABLES (referenced in code, NOT in DB) ===');
console.log(missingTables.length ? missingTables.map(([n, f]) => `  ${n}   <- ${f}`).join('\n') : '  (none)');
console.log('\n=== MISSING RPCs (referenced in code, NOT in DB) ===');
console.log(missingRpcs.length ? missingRpcs.map(([n, f]) => `  ${n}   <- ${f}`).join('\n') : '  (none)');
