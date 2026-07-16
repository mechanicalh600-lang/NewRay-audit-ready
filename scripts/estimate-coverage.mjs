/**
 * Coverage Estimator — تخمین پوشش تست بر اساس نسبت خطوط
 *
 * NOTE: این جایگزین v8 coverage نیست، اما یک سیگنال معنی‌دار می‌دهد.
 * وقتی ابزار v8 در دسترس باشد، باید جایگزین شود.
 *
 * خروجی: برای هر ماژول معماری، تعداد خط کد و تعداد خط تست و نسبت.
 */

import { readFileSync, readdirSync, statSync } from 'fs';
import { join, extname } from 'path';

const ROOT = process.cwd();

function countLines(filePath) {
  try {
    const content = readFileSync(filePath, 'utf-8');
    // حذف خطوط خالی و کامنت‌های ساده
    const lines = content.split('\n').filter((l) => {
      const trimmed = l.trim();
      return trimmed && !trimmed.startsWith('//') && !trimmed.startsWith('*') && !trimmed.startsWith('/*');
    });
    return lines.length;
  } catch {
    return 0;
  }
}

function walkDir(dir, exts) {
  const results = [];
  try {
    const entries = readdirSync(dir);
    for (const entry of entries) {
      const full = join(dir, entry);
      const stat = statSync(full);
      if (stat.isDirectory()) {
        if (entry === '__tests__' || entry === 'node_modules' || entry === 'dist') continue;
        results.push(...walkDir(full, exts));
      } else if (exts.includes(extname(entry))) {
        results.push(full);
      }
    }
  } catch {
    // ignore
  }
  return results;
}

function findTestFiles(dir) {
  const results = [];
  try {
    const entries = readdirSync(dir);
    for (const entry of entries) {
      const full = join(dir, entry);
      const stat = statSync(full);
      if (stat.isDirectory()) {
        results.push(...findTestFiles(full));
      } else if (entry.endsWith('.test.ts') || entry.endsWith('.test.tsx')) {
        results.push(full);
      }
    }
  } catch {
    // ignore
  }
  return results;
}

const modules = [
  { name: 'domain/shared', path: 'domain/shared' },
  { name: 'domain/work-order', path: 'domain/work-order' },
  { name: 'lib/state-machine', path: 'lib/state-machine' },
  { name: 'lib/metadata-kernel', path: 'lib/metadata-kernel' },
  { name: 'lib/logging', path: 'lib/logging' },
  { name: 'lib/event-bus', path: 'lib/event-bus' },
];

console.log('═══════════════════════════════════════════════════════════════');
console.log('  RC4 Architectural Code — Coverage Estimation');
console.log('═══════════════════════════════════════════════════════════════');
console.log('');
console.log('Module                   Source LOC    Test LOC    Ratio    Status');
console.log('─────────────────────────────────────────────────────────────────');

let totalSource = 0;
let totalTest = 0;

for (const mod of modules) {
  const sourceFiles = walkDir(join(ROOT, mod.path), ['.ts']).filter((f) => !f.includes('__tests__'));
  const testFiles = walkDir(join(ROOT, mod.path, '__tests__'), ['.ts']);

  let sourceLOC = 0;
  for (const f of sourceFiles) sourceLOC += countLines(f);

  let testLOC = 0;
  for (const f of testFiles) testLOC += countLines(f);

  totalSource += sourceLOC;
  totalTest += testLOC;

  const ratio = sourceLOC > 0 ? ((testLOC / sourceLOC) * 100).toFixed(0) : '0';
  const status = Number(ratio) >= 50 ? '✅ GOOD' : Number(ratio) >= 30 ? '⚠️  FAIR' : '❌ LOW';

  console.log(
    `${mod.name.padEnd(24)} ${String(sourceLOC).padStart(8)}    ${String(testLOC).padStart(7)}    ${String(ratio).padStart(4)}%    ${status}`
  );
}

console.log('─────────────────────────────────────────────────────────────────');
const totalRatio = totalSource > 0 ? ((totalTest / totalSource) * 100).toFixed(0) : '0';
console.log(
  `${'TOTAL'.padEnd(24)} ${String(totalSource).padStart(8)}    ${String(totalTest).padStart(7)}    ${String(totalRatio).padStart(4)}%`
);
console.log('');
console.log('⚠️  NOTE: این تخمین بر اساس نسبت خطوط تست/کد است، نه اجرای واقعی.');
console.log('    برای coverage دقیق، باید `vitest --coverage` با v8 provider اجرا شود.');
console.log('    اما این نسبت سیگنال معنی‌دار می‌دهد: تست‌ها کدام ماژول‌ها را پوشش می‌دهند.');
console.log('');

// شمارش تست‌ها
const allTests = [
  ...findTestFiles(join(ROOT, 'domain')),
  ...findTestFiles(join(ROOT, 'lib')),
  ...findTestFiles(join(ROOT, 'services')),
  ...findTestFiles(join(ROOT, 'utils')),
];
console.log(`Total test files: ${allTests.length}`);
console.log(`(هدف: 70%+ روی کد معماری جدید)`);
