/**
 * راه‌اندازی کامل DB برای استقرار production (یک دستور)
 * Usage: node scripts/setup-production-db.mjs
 */
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function run(label, script) {
  return new Promise((resolve, reject) => {
    console.log(`\n=== ${label} ===`);
    const child = spawn(process.execPath, [path.join(ROOT, 'scripts', script)], {
      cwd: ROOT,
      stdio: 'inherit',
      env: process.env,
    });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${script} exited ${code}`))));
  });
}

try {
  await run('Schema (schema_full.sql)', 'setup-fresh-db.mjs');
  await run('Migrations', 'apply-all-migrations.mjs');
  await run('Admin user (bootstrap)', 'seed-admin.mjs');
  console.log('\n=== Optional: app DB role ===');
  console.log('Run: npm run db:setup-app-role');
  console.log('Then set POSTGRES_USER=newray_app in API .env.local\n');
  console.log('Production DB ready.');
} catch (e) {
  console.error('\nSetup failed:', e.message);
  process.exit(1);
}
