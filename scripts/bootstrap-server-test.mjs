/**
 * راه‌اندازی اولیه E:\SERVER_TEST\newray
 * Usage: node scripts/bootstrap-server-test.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';
import pg from 'pg';

const SOURCE = path.resolve('E:/NewRay');
const TARGET = path.resolve('E:/SERVER_TEST/newray');
const SOURCE_ENV = path.join(SOURCE, '.env.local');

function parseEnv(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  for (const line of fs.readFileSync(filePath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const i = trimmed.indexOf('=');
    if (i <= 0) continue;
    out[trimmed.slice(0, i).trim()] = trimmed.slice(i + 1).trim().replace(/^['"]|['"]$/g, '');
  }
  return out;
}

function robocopyMirror() {
  console.log('Copying project to', TARGET);
  fs.mkdirSync(TARGET, { recursive: true });
  const r = spawnSync(
    'robocopy',
    [
      SOURCE,
      TARGET,
      '/E',
      '/XD', 'node_modules', 'dist', 'local-storage', '.git',
      '/XF', '*.log',
      '/NFL', '/NDL', '/NJH', '/NJS', '/NP',
    ],
    { encoding: 'utf8' }
  );
  const code = r.status ?? 1;
  if (code >= 8) {
    console.error('robocopy failed:', r.stdout, r.stderr);
    process.exit(1);
  }
}

async function ensureDatabase(pgPassword) {
  const dbName = 'newray_test';
  const client = new pg.Client({
    host: '127.0.0.1',
    port: 5432,
    database: 'postgres',
    user: 'postgres',
    password: pgPassword,
  });
  await client.connect();
  const exists = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
  if (!exists.rowCount) {
    await client.query(`CREATE DATABASE ${dbName} ENCODING 'UTF8'`);
    console.log('Created database:', dbName);
  } else {
    console.log('Database exists:', dbName);
  }
  await client.end();
}

function writeEnv(base) {
  const pgPass = base.POSTGRES_PASSWORD;
  if (!pgPass) {
    console.error('POSTGRES_PASSWORD missing in E:\\NewRay\\.env.local');
    process.exit(1);
  }
  const appPass = base.POSTGRES_APP_PASSWORD || pgPass;
  const apiKey = 'server-test-local-key';
  const jwt = 'server-test-jwt-secret-32chars-min';
  const content = `# SERVER_TEST — auto-generated
POSTGRES_HOST=127.0.0.1
POSTGRES_PORT=5432
POSTGRES_DB=newray_test
POSTGRES_USER=postgres
POSTGRES_PASSWORD=${pgPass}
POSTGRES_APP_PASSWORD=${appPass}

API_POSTGRES_USER=newray_app
API_POSTGRES_PASSWORD=${appPass}

LOCAL_API_PORT=3010
LOCAL_API_KEY=${apiKey}
LOCAL_API_JWT_SECRET=${jwt}
LOCAL_API_REQUIRE_SESSION=true
LOCAL_API_CORS_ORIGIN=http://127.0.0.1:5180

API_POOL_MAX=20
LOCAL_API_MAX_LIMIT=1000
LOCAL_API_MAX_BODY_MB=15
LOCAL_API_STORAGE_BUCKETS=avatars,inspection-media,documents,attachments,org-logos
MIN_PASSWORD_LENGTH=8

VITE_DEV_PORT=5180
VITE_API_URL=http://127.0.0.1:5180
VITE_API_KEY=${apiKey}
VITE_INTERNAL_NETWORK=true
VITE_BASE_URL=/
`;
  fs.writeFileSync(path.join(TARGET, '.env.local'), content, 'utf8');
  console.log('Wrote .env.local');
}

function npm(args, cwd) {
  console.log('>', 'npm', args.join(' '));
  const r = spawnSync('npm', args, { cwd, stdio: 'inherit', shell: true, env: process.env });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

async function main() {
  const base = parseEnv(SOURCE_ENV);
  robocopyMirror();
  await ensureDatabase(base.POSTGRES_PASSWORD);
  writeEnv(base);
  npm(['ci'], TARGET);
  npm(['run', 'db:setup:production'], TARGET);
  npm(['run', 'db:setup-app-role'], TARGET);

  const readme = `# رای‌نو — SERVER_TEST

## دسترسی
- URL: http://127.0.0.1:5180
- کاربر: admin
- رمز: admin (در اولین ورود تغییر دهید)

## اجرا
cd E:\\SERVER_TEST\\newray
npm run dev:stack

## دیتابیس
- نام: newray_test (جدا از newray توسعه)
- API port: 3010
`;
  fs.writeFileSync(path.resolve('E:/SERVER_TEST/README.txt'), readme, 'utf8');
  console.log('\nBootstrap complete. Start with: cd E:\\SERVER_TEST\\newray && npm run dev:stack');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
