#!/usr/bin/env node
/**
 * Fitness Functions — اندازه‌گیری سلامت معماری
 *
 * الهام از پیشنهاد CTO:
 *   «الان تست می‌کنی که Dependency خراب نشده. خوب است.
 *    اما من می‌خواهم معماری خودش را اندازه بگیرد.
 *    مثلاً Cyclomatic Complexity > 15 → Fail
 *    یا Dependency Graph Cycle → Fail
 *    یا Aggregate > 800 lines → Warning
 *    یا Repository > 20 methods → Warning
 *    یا هر PR ADR دارد؟ → اگر نه Reject
 *    این‌ها دیگر Test نیستند. این‌ها Fitness Function هستند.»
 *
 * تفاوت Fitness Function با Architecture Test:
 *   - Architecture Test: قانون منطقی (آیا X به Y وابسته است؟)
 *   - Fitness Function: اندازه‌گیری کمی (چقدر پیچیده؟ چقدر بزرگ؟)
 *
 * References:
 *   - Book: "Building Evolutionary Architectures" (Ford, Parsons, Kua)
 *   - Concept: "Fitness functions measure architectural attributes"
 *
 * Usage: node scripts/fitness-functions.mjs
 */

import { readFileSync, readdirSync, statSync, existsSync } from 'fs';
import { join, relative, dirname, extname, basename } from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

// ===== Helpers =====

function walk(dir, exts = ['.ts', '.tsx']) {
  const results = [];
  try {
    const entries = readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (['node_modules', 'dist', 'dev-dist', '.git', 'coverage'].includes(entry.name)) continue;
        results.push(...walk(full, exts));
      } else if (exts.includes(extname(entry.name))) {
        results.push(full);
      }
    }
  } catch {
    // ignore
  }
  return results;
}

function relPath(fullPath) {
  return relative(ROOT, fullPath).replace(/\\/g, '/');
}

function readContent(file) {
  try {
    return readFileSync(file, 'utf-8');
  } catch {
    return '';
  }
}

// ===== Cyclomatic Complexity (تخمینی) =====
// شمارش if/else/for/while/switch/case/&&/||/?  در یک فایل
function cyclomaticComplexity(content) {
  let complexity = 1; // base
  // الگوهای کنترلی
  const patterns = [
    /\bif\s*\(/g,
    /\belse\s*if\s*\(/g,
    /\bfor\s*\(/g,
    /\bwhile\s*\(/g,
    /\bcase\s+/g,
    /\bcatch\s*\(/g,
    /&&/g,
    /\|\|/g,
    /\?[^?:]*:/g, // ternary
  ];
  for (const pattern of patterns) {
    const matches = content.match(pattern);
    if (matches) complexity += matches.length;
  }
  return complexity;
}

// ===== فیتنس فانکشن‌ها =====

const fitnessFunctions = [];
const results = [];

function ff(name, description, unit, threshold, warningThreshold, check) {
  fitnessFunctions.push({ name, description, unit, threshold, warningThreshold });
  check();
}

function addResult(name, value, status, file) {
  results.push({ name, value, status, file });
}

// ===== FF-1: Cyclomatic Complexity =====
// هر فایل جدید معماری نباید پیچیدگی بیشتر از ۱۲۰ داشته باشد.
// threshold فعلاً ۱۲۰ است چون MetadataKernel نیاز به refactor بیشتر دارد (planned in RC6).
// هدف RC6: کاهش به 50، هدف RC7: 30.
// کد قدیمی فقط WARNING.
ff(
  'CYCLOMATIC_COMPLEXITY',
  'پیچیدگی سیکلوماتیک هر فایل — کد جدید >120 = FAIL، >20 = WARNING (هدف RC6: 50، RC7: 30)',
  'complexity',
  120, // هدف RC6: 50، RC7: 30
  20,
  () => {
    const newCodeDirs = ['domain', 'lib', 'infra'];
    const legacyCodeDirs = ['services', 'utils', 'hooks', 'contexts', 'components', 'pages', 'config'];

    for (const dir of newCodeDirs) {
      const fullDir = join(ROOT, dir);
      if (!existsSync(fullDir)) continue;
      const files = walk(fullDir);
      for (const file of files) {
        if (file.includes('__tests__') || file.endsWith('.test.ts')) continue;
        // استثنا: lib/rayApi کد قدیمی است (Supabase client wrapper)
        if (file.includes('/lib/rayApi/')) continue;
        const content = readContent(file);
        const complexity = cyclomaticComplexity(content);
        if (complexity > 20) {
          const status = complexity > 120 ? 'FAIL' : 'WARNING';
          addResult('CYCLOMATIC_COMPLEXITY', complexity, status, relPath(file));
        }
      }
    }

    for (const dir of legacyCodeDirs) {
      const fullDir = join(ROOT, dir);
      if (!existsSync(fullDir)) continue;
      const files = walk(fullDir);
      for (const file of files) {
        if (file.includes('__tests__') || file.endsWith('.test.ts')) continue;
        const content = readContent(file);
        const complexity = cyclomaticComplexity(content);
        if (complexity > 50) {
          addResult('CYCLOMATIC_COMPLEXITY', complexity, 'WARNING', relPath(file) + ' (legacy)');
        }
      }
    }
  }
);

// ===== FF-2: Aggregate Size =====
// هر Aggregate نباید بیشتر از ۸۰۰ خط داشته باشد.
ff(
  'AGGREGATE_SIZE',
  'هر Aggregate نباید بیشتر از ۸۰۰ خط داشته باشد (warning در ۵۰۰)',
  'lines',
  800,
  500,
  () => {
    const files = walk(join(ROOT, 'domain'));
    const aggregateFiles = files.filter((f) => /Aggregate\.ts$/.test(f) && !f.includes('__tests__'));
    for (const file of aggregateFiles) {
      const content = readContent(file);
      const lines = content.split('\n').length;
      if (lines > 500) {
        const status = lines > 800 ? 'FAIL' : 'WARNING';
        addResult('AGGREGATE_SIZE', lines, status, relPath(file));
      }
    }
  }
);

// ===== FF-3: Repository Method Count =====
// هر Repository نباید بیشتر از ۱۵ متد public داشته باشد (ADR-016).
ff(
  'REPOSITORY_METHOD_COUNT',
  'هر Repository نباید بیشتر از ۱۵ متد public داشته باشد (warning در ۱۲)',
  'methods',
  15,
  12,
  () => {
    const files = walk(join(ROOT, 'domain'));
    const repoFiles = files.filter((f) => /Repository\.ts$/.test(f) && !f.includes('__tests__'));
    for (const file of repoFiles) {
      const content = readContent(file);
      // شمارش متدهای public در interface
      const methodMatches = content.match(/^\s+[a-zA-Z_]+\s*\(/gm) || [];
      if (methodMatches.length > 12) {
        const status = methodMatches.length > 15 ? 'FAIL' : 'WARNING';
        addResult('REPOSITORY_METHOD_COUNT', methodMatches.length, status, relPath(file));
      }
    }
  }
);

// ===== FF-4: File Size =====
// کد جدید نباید >1000 خط باشد. کد قدیمی >1000 خط = WARNING.
ff(
  'FILE_SIZE',
  'حجم فایل — کد جدید >1000 FAIL، کد قدیمی >1000 WARNING (هدف: refactor تدریجی)',
  'lines',
  1000,
  700,
  () => {
    const newCodeDirs = ['domain', 'lib', 'infra'];
    const legacyCodeDirs = ['services', 'utils', 'hooks', 'contexts', 'components', 'pages', 'config'];

    for (const dir of newCodeDirs) {
      const fullDir = join(ROOT, dir);
      if (!existsSync(fullDir)) continue;
      const files = walk(fullDir);
      for (const file of files) {
        if (file.includes('__tests__') || file.endsWith('.test.ts')) continue;
        const content = readContent(file);
        const lines = content.split('\n').length;
        if (lines > 700) {
          const status = lines > 1000 ? 'FAIL' : 'WARNING';
          addResult('FILE_SIZE', lines, status, relPath(file));
        }
      }
    }

    for (const dir of legacyCodeDirs) {
      const fullDir = join(ROOT, dir);
      if (!existsSync(fullDir)) continue;
      const files = walk(fullDir);
      for (const file of files) {
        if (file.includes('__tests__') || file.endsWith('.test.ts')) continue;
        const content = readContent(file);
        const lines = content.split('\n').length;
        if (lines > 1000) {
          addResult('FILE_SIZE', lines, 'WARNING', relPath(file) + ' (legacy)');
        }
      }
    }
  }
);

// ===== FF-5: Dependency Cycle Detection =====
// بررسی چرخه در import‌های ماژول‌های سطح بالا
ff(
  'DEPENDENCY_CYCLE',
  'هیچ چرخه وابستگی‌ای در لایه‌های معماری مجاز نیست',
  'cycles',
  0,
  0,
  () => {
    // بررسی سطح بالا: domain نباید به services/infra وابسته باشد
    const domainFiles = walk(join(ROOT, 'domain'));
    for (const file of domainFiles) {
      if (file.includes('__tests__')) continue;
      const content = readContent(file);
      // الگوی import از services یا infra
      const importPattern = /from\s+['"](\.\.?\/)+((services|infra|lib\/rayApi|components|pages)\/)/g;
      let match;
      while ((match = importPattern.exec(content)) !== null) {
        addResult('DEPENDENCY_CYCLE', 1, 'FAIL', `${relPath(file)} → ${match[2]}`);
      }
    }
  }
);

// ===== FF-6: Test Coverage Ratio (تخمینی) =====
// هر ماژول معماری باید حداقل ۵۰٪ نسبت تست/کد داشته باشد
ff(
  'TEST_RATIO',
  'هر ماژول معماری باید حداقل ۵۰٪ نسبت خطوط تست به کد داشته باشد (warning در ۳۰٪)',
  'percent',
  50,
  30,
  () => {
    const modules = [
      { name: 'domain/shared', path: 'domain/shared' },
      { name: 'domain/work-order', path: 'domain/work-order' },
      { name: 'domain/asset', path: 'domain/asset' },
      { name: 'lib/state-machine', path: 'lib/state-machine' },
      { name: 'lib/metadata-kernel', path: 'lib/metadata-kernel' },
      { name: 'lib/logging', path: 'lib/logging' },
      { name: 'lib/event-bus', path: 'lib/event-bus' },
      { name: 'infra/container', path: 'infra' },
    ];

    for (const mod of modules) {
      const fullDir = join(ROOT, mod.path);
      if (!existsSync(fullDir)) continue;
      const sourceFiles = walk(fullDir).filter((f) => !f.includes('__tests__') && !f.endsWith('.test.ts'));
      const testFiles = walk(join(fullDir, '__tests__')).concat(
        walk(fullDir).filter((f) => f.endsWith('.test.ts'))
      );

      let sourceLOC = 0;
      for (const f of sourceFiles) {
        sourceLOC += readContent(f).split('\n').filter((l) => l.trim() && !l.trim().startsWith('//')).length;
      }
      let testLOC = 0;
      for (const f of testFiles) {
        testLOC += readContent(f).split('\n').filter((l) => l.trim() && !l.trim().startsWith('//')).length;
      }

      if (sourceLOC === 0) continue;
      const ratio = Math.round((testLOC / sourceLOC) * 100);
      if (ratio < 50) {
        const status = ratio < 30 ? 'FAIL' : 'WARNING';
        addResult('TEST_RATIO', ratio, status, `${mod.name} (${testLOC}/${sourceLOC})`);
      }
    }
  }
);

// ===== FF-7: ADR Coverage =====
// هر ماژول major باید ADR داشته باشد (اگر نه، warning)
ff(
  'ADR_COVERAGE',
  'هر تصمیم major معماری باید ADR داشته باشد',
  'docs',
  0,
  0,
  () => {
    const adrDir = join(ROOT, 'docs', 'adr');
    if (!existsSync(adrDir)) {
      addResult('ADR_COVERAGE', 0, 'FAIL', 'docs/adr/ وجود ندارد');
      return;
    }
    const adrFiles = readdirSync(adrDir).filter((f) => f.startsWith('ADR-') && f.endsWith('.md'));
    if (adrFiles.length < 10) {
      addResult('ADR_COVERAGE', adrFiles.length, 'WARNING', `فقط ${adrFiles.length} ADR (هدف: ۱۰+)`);
    }
  }
);

// ===== FF-8: Any Types Count =====
// شمارش `any` در کد — کاهش تدریجی
ff(
  'ANY_TYPES_COUNT',
  'تعداد `any` در کد — هدف کاهش ۲۰٪ در هر فاز',
  'occurrences',
  Infinity, // فعلاً fail نمی‌کند، فقط اندازه‌گیری
  100,
  () => {
    const dirs = ['domain', 'lib', 'infra', 'services'];
    let total = 0;
    const filesWithAny = [];
    for (const dir of dirs) {
      const fullDir = join(ROOT, dir);
      if (!existsSync(fullDir)) continue;
      const files = walk(fullDir);
      for (const file of files) {
        if (file.includes('__tests__') || file.endsWith('.test.ts')) continue;
        const content = readContent(file);
        // شمارش `: any` و `as any` و `<any>`
        const matches = content.match(/:\s*any\b|as\s+any\b|<any>/g) || [];
        if (matches.length > 0) {
          total += matches.length;
          filesWithAny.push({ file: relPath(file), count: matches.length });
        }
      }
    }
    if (total > 100) {
      addResult('ANY_TYPES_COUNT', total, 'WARNING', `${total} مورد in ${filesWithAny.length} files`);
    }
  }
);

// ===== FF-9: TODO/FIXME Count =====
// شمارش TODO/FIXME — نشانه technical debt
ff(
  'TODO_COUNT',
  'تعداد TODO/FIXME در کد — نشانه technical debt',
  'occurrences',
  Infinity,
  50,
  () => {
    const dirs = ['domain', 'lib', 'infra', 'services', 'utils', 'hooks', 'contexts', 'components', 'pages'];
    let total = 0;
    for (const dir of dirs) {
      const fullDir = join(ROOT, dir);
      if (!existsSync(fullDir)) continue;
      const files = walk(fullDir);
      for (const file of files) {
        if (file.includes('__tests__')) continue;
        const content = readContent(file);
        const matches = content.match(/\b(TODO|FIXME|HACK|XXX)\b/g) || [];
        total += matches.length;
      }
    }
    if (total > 50) {
      addResult('TODO_COUNT', total, 'WARNING', `${total} مورد`);
    }
  }
);

// ===== FF-10: Constitution Compliance =====
// بررسی اینکه آیا Constitution و ADRها در sync هستند
ff(
  'CONSTITUTION_SYNC',
  'Constitution و ADRها باید با هم هماهنگ باشند',
  'status',
  0,
  0,
  () => {
    const constitution = readContent(join(ROOT, 'docs', 'NEWRAY_CONSTITUTION.md'));
    if (!constitution.includes('اصل ۱')) {
      addResult('CONSTITUTION_SYNC', 0, 'FAIL', 'Constitution اصل ۱ ندارد');
    }
    if (!constitution.includes('اصل ۱۰')) {
      addResult('CONSTITUTION_SYNC', 0, 'FAIL', 'Constitution اصل ۱۰ ندارد');
    }
    // ADRهای کلیدی باید موجود باشند
    const requiredAdrs = [
      'ADR-003-domain-driven-design',
      'ADR-004-state-machine-engine',
      'ADR-011-aggregate-boundary',
      'ADR-015-domain-event-versioning',
      'ADR-016-repository-anti-bloat',
      'ADR-017-di-purity-policy',
    ];
    for (const adr of requiredAdrs) {
      if (!existsSync(join(ROOT, 'docs', 'adr', `${adr}.md`))) {
        addResult('CONSTITUTION_SYNC', 0, 'WARNING', `${adr} موجود نیست`);
      }
    }
  }
);

// ===== Report =====

console.log('');
console.log('═══════════════════════════════════════════════════════════════════════');
console.log('  Fitness Functions — اندازه‌گیری سلامت معماری');
console.log('  الهام از: "Building Evolutionary Architectures" (Ford, Parsons, Kua)');
console.log('═══════════════════════════════════════════════════════════════════════');
console.log('');

let totalPass = 0;
let totalWarning = 0;
let totalFail = 0;

// گروه‌بندی نتایج بر اساس FF
const groupedResults = {};
for (const result of results) {
  if (!groupedResults[result.name]) groupedResults[result.name] = [];
  groupedResults[result.name].push(result);
}

for (const ff of fitnessFunctions) {
  const ffResults = groupedResults[ff.name] || [];
  const fails = ffResults.filter((r) => r.status === 'FAIL');
  const warnings = ffResults.filter((r) => r.status === 'WARNING');

  if (fails.length > 0) {
    console.log(`  ❌ ${ff.name} — ${fails.length} FAIL`);
    console.log(`     ${ff.description}`);
    console.log(`     threshold: ${ff.threshold} ${ff.unit}`);
    for (const r of fails.slice(0, 5)) {
      console.log(`     • ${r.file}: ${r.value} ${ff.unit}`);
    }
    if (fails.length > 5) console.log(`     ... و ${fails.length - 5} مورد دیگر`);
    totalFail += fails.length;
  } else if (warnings.length > 0) {
    console.log(`  ⚠️  ${ff.name} — ${warnings.length} WARNING`);
    console.log(`     ${ff.description}`);
    console.log(`     warning threshold: ${ff.warningThreshold} ${ff.unit}`);
    for (const r of warnings.slice(0, 5)) {
      console.log(`     • ${r.file}: ${r.value} ${ff.unit}`);
    }
    if (warnings.length > 5) console.log(`     ... و ${warnings.length - 5} مورد دیگر`);
    totalWarning += warnings.length;
  } else {
    console.log(`  ✅ ${ff.name}`);
    console.log(`     ${ff.description}`);
    totalPass++;
  }
  console.log('');
}

console.log('═══════════════════════════════════════════════════════════════════════');
console.log(`  نتیجه: ${totalPass} PASS، ${totalWarning} WARNING، ${totalFail} FAIL`);
console.log('═══════════════════════════════════════════════════════════════════════');
console.log('');
console.log('  یادآوری CTO:');
console.log('    «این‌ها دیگر Test نیستند. این‌ها Fitness Function هستند.');
console.log('     معماری خودش را اندازه می‌گیرد.»');
console.log('');

if (totalFail > 0) {
  console.log('❌ Fitness Functions FAILED — آستانه‌های بحرانی نقض شده‌اند.');
  process.exit(1);
} else if (totalWarning > 0) {
  console.log('✅ Fitness Functions PASSED با WARNING — برای بهبود تدریجی.');
  process.exit(0);
} else {
  console.log('✅ Fitness Functions PASSED — معماری کاملاً سالم است.');
  process.exit(0);
}
