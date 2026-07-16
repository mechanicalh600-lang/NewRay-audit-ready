/**
 * بررسی آمادگی قبل از استقرار (بدون نیاز به DB)
 * Usage: npm run preflight
 */
import { spawnSync } from 'child_process';

const steps = [
  ['Typecheck', ['run', 'typecheck']],
  ['Unit tests', ['run', 'test:unit']],
  ['Production build', ['run', 'build']],
];

let failed = false;
for (const [label, args] of steps) {
  process.stdout.write(`${label} ... `);
  const r = spawnSync('npm', args, { stdio: 'pipe', shell: true, encoding: 'utf8' });
  if (r.status === 0) {
    console.log('OK');
  } else {
    console.log('FAIL');
    if (r.stdout) process.stdout.write(r.stdout);
    if (r.stderr) process.stderr.write(r.stderr);
    failed = true;
    break;
  }
}

if (failed) {
  console.error('\nPreflight failed — fix errors before deploy.');
  process.exit(1);
}

console.log('\nPreflight passed. Next on server:');
console.log('  1. npm run db:setup:production');
console.log('  2. npm run db:setup-app-role');
console.log('  3. npm run build (with .env.production)');
console.log('  4. See docs/deploy-checklist.md');
