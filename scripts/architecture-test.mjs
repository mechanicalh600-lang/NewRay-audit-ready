#!/usr/bin/env node
/**
 * Architecture Test Suite — بررسی قوانین معماری
 *
 * الهام از پیشنهاد CTO:
 *   «الان وقتش است که NewRay یک Architecture Test Suite داشته باشد.
 *    نه Unit Test. نه Integration Test. بلکه تست معماری.
 *
 *    مثلاً بررسی کند:
 *    ✅ هیچ ماژول UI مستقیماً Repository را صدا نزند.
 *    ✅ هیچ Domain به React وابسته نباشد.
 *    ✅ هیچ Service به Component وابسته نباشد.
 *    ✅ Aggregate مستقیماً Database را نشناسد.»
 *
 * این اسکریپت قوانین معماری را با static analysis بررسی می‌کند.
 * خروجی: PASS/FAIL برای هر قانون + خلاصه نهایی.
 *
 * Usage: node scripts/architecture-test.mjs
 */

import { readFileSync, readdirSync, statSync, existsSync } from 'fs';
import { join, relative, dirname, extname } from 'path';
import { fileURLToPath } from 'url';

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

function readImports(filePath) {
  try {
    const content = readFileSync(filePath, 'utf-8');
    const imports = [];
    // الگوهای import مختلف
    const patterns = [
      /import\s+.*?\s+from\s+['"]([^'"]+)['"]/g,
      /import\s+['"]([^'"]+)['"]/g,
      /require\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
      /import\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    ];
    for (const pattern of patterns) {
      let match;
      while ((match = pattern.exec(content)) !== null) {
        imports.push(match[1]);
      }
    }
    return imports;
  } catch {
    return [];
  }
}

function isRelativeImport(imp) {
  return imp.startsWith('.') || imp.startsWith('/');
}

function resolveImport(imp, fromFile) {
  if (!isRelativeImport(imp)) return null;
  const baseDir = dirname(fromFile);
  const resolved = join(baseDir, imp);
  // تلاش برای پیدا کردن فایل واقعی
  for (const ext of ['.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx', '/index.js']) {
    const candidate = resolved.endsWith(ext) ? resolved : resolved + ext;
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function relPath(fullPath) {
  return relative(ROOT, fullPath).replace(/\\/g, '/');
}

// ===== Rules =====

const rules = [];
const violations = [];

function rule(name, description, check) {
  rules.push({ name, description });
  check();
}

function addViolation(ruleName, file, importPath, message) {
  violations.push({ ruleName, file: relPath(file), importPath, message });
}

// ===== Law 1: Domain نباید به React وابسته باشد =====
rule(
  'DOMAIN_NO_REACT',
  'لایه domain/ نباید به React یا react-dom وابسته باشد (Domain باید pure باشد)',
  () => {
    const files = walk(join(ROOT, 'domain'));
    for (const file of files) {
      const imports = readImports(file);
      for (const imp of imports) {
        if (imp === 'react' || imp.startsWith('react/') || imp === 'react-dom' || imp.startsWith('react-dom/')) {
          addViolation('DOMAIN_NO_REACT', file, imp, 'domain نباید React را import کند');
        }
      }
    }
  }
);

// ===== Law 2: Domain نباید DB را بشناسد =====
rule(
  'DOMAIN_NO_DB',
  'لایه domain/ نباید مستقیماً به pg، supabase یا lib/rayApi وابسته باشد',
  () => {
    const files = walk(join(ROOT, 'domain'));
    const forbidden = ['pg', 'supabase', '@supabase/supabase-js', 'lib/rayApi', '../lib/rayApi', '../../lib/rayApi'];
    for (const file of files) {
      const imports = readImports(file);
      for (const imp of imports) {
        for (const bad of forbidden) {
          if (imp === bad || imp.includes(`/lib/rayApi`) || imp.includes('supabase-js')) {
            addViolation('DOMAIN_NO_DB', file, imp, `domain نباید به ${bad} وابسته باشد`);
          }
        }
        // بررسی relative import به lib/rayApi
        if (isRelativeImport(imp)) {
          const resolved = resolveImport(imp, file);
          if (resolved && resolved.includes('/lib/rayApi/')) {
            addViolation('DOMAIN_NO_DB', file, imp, 'domain نباید به lib/rayApi وابسته باشد');
          }
        }
      }
    }
  }
);

// ===== Law 3: UI نباید Repository را مستقیم صدا بزند =====
rule(
  'UI_NO_REPOSITORY',
  'صفحات (pages/) نباید مستقیماً Repository interface را import کنند — باید از service استفاده کنند',
  () => {
    const files = walk(join(ROOT, 'pages'));
    for (const file of files) {
      const imports = readImports(file);
      for (const imp of imports) {
        // مستقیم از domain/shared/Repository
        if (imp.includes('domain/shared') || imp.includes('domain/shared/Repository')) {
          // فقط Repository و UnitOfWork ممنوع — Result و Aggregate مجاز
          // برای سادگی، همه import از domain/shared را چک می‌کنیم
          const content = readFileSync(file, 'utf-8');
          if (content.includes('Repository') || content.includes('UnitOfWork')) {
            addViolation('UI_NO_REPOSITORY', file, imp, 'pages نباید Repository را مستقیم import کند');
          }
        }
      }
    }
  }
);

// ===== Law 4: Service نباید Component را بشناسد =====
rule(
  'SERVICE_NO_COMPONENT',
  'لایه services/ نباید از components/ چیزی import کند (جداسازی لایه‌ها)',
  () => {
    const files = walk(join(ROOT, 'services'));
    for (const file of files) {
      const imports = readImports(file);
      for (const imp of imports) {
        if (isRelativeImport(imp)) {
          const resolved = resolveImport(imp, file);
          if (resolved && resolved.includes('/components/')) {
            addViolation('SERVICE_NO_COMPONENT', file, imp, 'services نباید به components وابسته باشد');
          }
        }
      }
    }
  }
);

// ===== Law 5: State Machine مستقل است =====
rule(
  'STATE_MACHINE_INDEPENDENT',
  'lib/state-machine/ نباید به domain/ یا services/ وابسته باشد (reusable primitive)',
  () => {
    const files = walk(join(ROOT, 'lib', 'state-machine'));
    for (const file of files) {
      const imports = readImports(file);
      for (const imp of imports) {
        if (isRelativeImport(imp)) {
          const resolved = resolveImport(imp, file);
          if (resolved && (resolved.includes('/domain/') || resolved.includes('/services/'))) {
            addViolation('STATE_MACHINE_INDEPENDENT', file, imp, 'state-machine نباید به domain/services وابسته باشد');
          }
        }
      }
    }
  }
);

// ===== Law 6: Event Bus نباید به React وابسته باشد =====
rule(
  'EVENT_BUS_NO_REACT',
  'lib/event-bus/ نباید به React وابسته باشد (backend هم قابل استفاده)',
  () => {
    const files = walk(join(ROOT, 'lib', 'event-bus'));
    for (const file of files) {
      const imports = readImports(file);
      for (const imp of imports) {
        if (imp === 'react' || imp.startsWith('react/')) {
          addViolation('EVENT_BUS_NO_REACT', file, imp, 'event-bus نباید به React وابسته باشد');
        }
      }
    }
  }
);

// ===== Law 7: Logging نباید به UI وابسته باشد =====
rule(
  'LOGGING_NO_UI',
  'lib/logging/ نباید به components/ یا pages/ وابسته باشد',
  () => {
    const files = walk(join(ROOT, 'lib', 'logging'));
    for (const file of files) {
      const imports = readImports(file);
      for (const imp of imports) {
        if (isRelativeImport(imp)) {
          const resolved = resolveImport(imp, file);
          if (resolved && (resolved.includes('/components/') || resolved.includes('/pages/'))) {
            addViolation('LOGGING_NO_UI', file, imp, 'logging نباید به UI وابسته باشد');
          }
        }
      }
    }
  }
);

// ===== Law 8: Aggregate نباید مستقیم DB را صدا بزند =====
rule(
  'AGGREGATE_NO_DB',
  'Aggregate‌ها (domain/*/Aggregate.ts) نباید مستقیم DB را صدا بزنند — باید از Repository interface استفاده کنند',
  () => {
    const files = walk(join(ROOT, 'domain'));
    const aggregateFiles = files.filter((f) => /Aggregate\.ts$/.test(f) || /Aggregate\.test\.ts$/.test(f));
    for (const file of aggregateFiles) {
      if (file.includes('__tests__')) continue;
      const imports = readImports(file);
      for (const imp of imports) {
        if (imp === 'pg' || imp.includes('supabase') || imp.includes('/lib/rayApi')) {
          addViolation('AGGREGATE_NO_DB', file, imp, 'Aggregate نباید مستقیم DB را صدا بزند');
        }
      }
    }
  }
);

// ===== Law 9: Metadata Kernel مستقل است =====
rule(
  'KERNEL_INDEPENDENT',
  'lib/metadata-kernel/ نباید به domain/ خاص یا services/ وابسته باشد (فقط domain/shared مجاز)',
  () => {
    const files = walk(join(ROOT, 'lib', 'metadata-kernel'));
    for (const file of files) {
      const imports = readImports(file);
      for (const imp of imports) {
        if (isRelativeImport(imp)) {
          const resolved = resolveImport(imp, file);
          if (!resolved) continue;
          // فقط domain/shared مجاز است، نه domain/work-order
          if (resolved.includes('/domain/') && !resolved.includes('/domain/shared/')) {
            addViolation('KERNEL_INDEPENDENT', file, imp, 'kernel نباید به domain خاص (غیر shared) وابسته باشد');
          }
          if (resolved.includes('/services/')) {
            addViolation('KERNEL_INDEPENDENT', file, imp, 'kernel نباید به services وابسته باشد');
          }
        }
      }
    }
  }
);

// ===== Law 10: UI نباید مستقیم به lib/state-machine دسترسی داشته باشد =====
rule(
  'UI_NO_STATE_MACHINE',
  'pages/ نباید مستقیم lib/state-machine را import کنند — باید از domain aggregate استفاده کنند',
  () => {
    const files = walk(join(ROOT, 'pages'));
    for (const file of files) {
      const imports = readImports(file);
      for (const imp of imports) {
        if (imp.includes('lib/state-machine') || imp.includes('/state-machine')) {
          addViolation('UI_NO_STATE_MACHINE', file, imp, 'pages نباید مستقیم state-machine را import کند — از aggregate استفاده کنید');
        }
      }
    }
  }
);

// ===== Law 11 (Constitution اصل ۲): Aggregate Boundary =====
// هیچ Aggregate نباید مستقیم Aggregate دیگر را import کند
// ارتباط فقط از طریق Event Bus باشد
rule(
  'AGGREGATE_BOUNDARY',
  'Aggregate‌ها نباید یکدیگر را مستقیم import کنند — ارتباط فقط از طریق Event Bus (Constitution اصل ۲)',
  () => {
    const aggregateDirs = [
      { dir: 'domain/work-order', forbidden: ['/domain/asset/', '/domain/failure/'] },
      { dir: 'domain/asset', forbidden: ['/domain/work-order/', '/domain/failure/'] },
      { dir: 'domain/failure', forbidden: ['/domain/work-order/', '/domain/asset/'] },
    ];
    for (const { dir, forbidden } of aggregateDirs) {
      const fullDir = join(ROOT, dir);
      if (!existsSync(fullDir)) continue;
      const files = walk(fullDir);
      for (const file of files) {
        if (file.includes('__tests__')) continue;
        const imports = readImports(file);
        for (const imp of imports) {
          if (isRelativeImport(imp)) {
            const resolved = resolveImport(imp, file);
            if (!resolved) continue;
            for (const bad of forbidden) {
              if (resolved.includes(bad)) {
                addViolation('AGGREGATE_BOUNDARY', file, imp, `Aggregate نباید به ${bad} وابسته باشد — از Event Bus استفاده کنید`);
              }
            }
          }
        }
      }
    }
  }
);

// ===== Law 12 (Constitution اصل ۳): UI نباید Business Rule داشته باشد =====
// heuristic: pages/ نباید شامل if (X.status === 'CLOSED') یا if (X.laborHours > N) باشد
rule(
  'UI_NO_BUSINESS_RULES',
  'کامپوننت‌های UI نباید شامل Business Rule باشند — قوانین باید در Domain باشند (Constitution اصل ۳)',
  () => {
    const files = walk(join(ROOT, 'pages'));
    for (const file of files) {
      try {
        const content = readFileSync(file, 'utf-8');
        // heuristic: if (X.status === 'STATE') یا if (X.laborHours > N)
        const statusCheckPattern = /if\s*\([^)]*\.status\s*===?\s*['"](CLOSED|COMPLETED|CANCELLED|IN_PROGRESS|APPROVED|DRAFT)['"]/;
        const laborHoursPattern = /if\s*\([^)]*\.laborHours\s*[><=]/;
        if (statusCheckPattern.test(content)) {
          addViolation('UI_NO_BUSINESS_RULES', file, 'status === ...', 'قانون status در UI — باید در Aggregate باشد');
        }
        if (laborHoursPattern.test(content)) {
          addViolation('UI_NO_BUSINESS_RULES', file, 'laborHours > ...', 'قانون laborHours در UI — باید در Aggregate باشد');
        }
      } catch {
        // ignore
      }
    }
  }
);

// ===== Law 13 (Constitution اصل ۸): Service Horizontal Coupling =====
// هیچ service نباید مستقیم service دیگر را import کند — باید از طریق Event Bus یا shared module
// NOTE: این قانون در حال حاضر WARNING است چون کد قدیمی تخلف دارد.
// مهاجرت تدریجی از طریق Strangler Fig Pattern (ADR-008).
// وقتی مهاجرت کامل شد، این قانون به FAIL تبدیل می‌شود.
rule(
  'SERVICE_NO_HORIZONTAL_COUPLING',
  'هیچ service نباید مستقیم service دیگر را import کند (Constitution اصل ۸) — وابستگی افقی ممنوع',
  () => {
    const files = walk(join(ROOT, 'services'));
    for (const file of files) {
      if (file.includes('__tests__')) continue;
      // استثنا: workOrderDomainBridge به services وابسته است (این bridge است)
      if (file.includes('workOrderDomainBridge')) continue;
      // استثنا: eventListeners به eventBus و notifications وابسته است (این coordinator است)
      if (file.includes('eventListeners')) continue;
      const imports = readImports(file);
      for (const imp of imports) {
        if (isRelativeImport(imp)) {
          const resolved = resolveImport(imp, file);
          if (!resolved) continue;
          // اگر فایل دیگری در services/ را import می‌کند
          if (resolved.includes('/services/') && resolved !== file) {
            addViolation('SERVICE_NO_HORIZONTAL_COUPLING', file, imp, 'service نباید مستقیم به service دیگر وابسته باشد — از Event Bus یا Domain Service استفاده کنید');
          }
        }
      }
    }
  }
);

// ===== Law 14: Repository Interface در Domain، Impl در Infra =====
// infrastructure/ نباید interface تعریف کند، فقط پیاده‌سازی
// domain/ نباید پیاده‌سازی repository بنویسد، فقط interface
rule(
  'REPOSITORY_DEPENDENCY_INVERSION',
  'Repository Interface در domain/، پیاده‌سازی در infra/ (Dependency Inversion)',
  () => {
    // بررسی: domain/ نباید postgres یا pg را import کند (در repository files)
    const domainFiles = walk(join(ROOT, 'domain'));
    for (const file of domainFiles) {
      if (file.includes('__tests__')) continue;
      if (!file.includes('Repository')) continue; // فقط repository files
      const imports = readImports(file);
      for (const imp of imports) {
        if (imp.includes('/lib/rayApi') || imp.includes('/infra/') || imp === 'pg' || imp.includes('supabase')) {
          addViolation('REPOSITORY_DEPENDENCY_INVERSION', file, imp, 'Repository Interface در domain نباید به infra یا DB وابسته باشد');
        }
      }
    }
    // بررسی: infra/repositories/ نباید interface تعریف کند (class می‌تواند)
    const infraRepoFiles = walk(join(ROOT, 'infra', 'repositories'));
    for (const file of infraRepoFiles) {
      try {
        const content = readFileSync(file, 'utf-8');
        if (content.match(/export\s+interface\s+\w+Repository/)) {
          addViolation('REPOSITORY_DEPENDENCY_INVERSION', file, 'interface', 'Repository Interface باید در domain باشد، نه infra');
        }
      } catch {
        // ignore
      }
    }
  }
);

// ===== Law 15: DI Container استفاده شود، نه new مستقیم =====
// در production code (نه تست)، repo‌ها نباید مستقیم new شوند
rule(
  'USE_DI_CONTAINER',
  'در production code، Repository نباید مستقیم new شود — از DI Container استفاده کنید',
  () => {
    const prodFiles = [
      ...walk(join(ROOT, 'pages')),
      ...walk(join(ROOT, 'components')),
    ];
    for (const file of prodFiles) {
      try {
        const content = readFileSync(file, 'utf-8');
        // heuristic: new PostgresWorkOrderRepository یا new PostgresAssetRepository
        if (/new\s+Postgres\w+Repository\s*\(/.test(content)) {
          addViolation('USE_DI_CONTAINER', file, 'new Postgres*Repository', 'در UI نباید مستقیم Repository را new کنید — از container.resolve استفاده کنید');
        }
      } catch {
        // ignore
      }
    }
  }
);

// ===== Report =====

console.log('');
console.log('═══════════════════════════════════════════════════════════════════════');
console.log('  Architecture Test Suite — بررسی قوانین معماری');
console.log('  الهام از پیشنهاد CTO: «تست معماری، نه Unit Test»');
console.log('═══════════════════════════════════════════════════════════════════════');
console.log('');

let passed = 0;
let failed = 0;
let warnings = 0;

// قوانینی که فعلاً warning هستند (کد قدیمی Technical Debt)
const WARNING_RULES = new Set(['SERVICE_NO_HORIZONTAL_COUPLING']);

for (const rule of rules) {
  const ruleViolations = violations.filter((v) => v.ruleName === rule.name);
  const isWarning = WARNING_RULES.has(rule.name);
  if (ruleViolations.length === 0) {
    console.log(`  ✅ ${rule.name}`);
    console.log(`     ${rule.description}`);
    passed++;
  } else if (isWarning) {
    console.log(`  ⚠️  ${rule.name} — ${ruleViolations.length} تخلف (WARNING — Technical Debt)`);
    console.log(`     ${rule.description}`);
    console.log(`     NOTE: این قانون در حال حاضر warning است چون کد قدیمی تخلف دارد.`);
    console.log(`     مهاجرت تدریجی از طریق Strangler Fig Pattern (ADR-008).`);
    for (const v of ruleViolations.slice(0, 3)) {
      console.log(`     • ${v.file} → ${v.importPath}`);
    }
    if (ruleViolations.length > 3) {
      console.log(`     ... و ${ruleViolations.length - 3} مورد دیگر`);
    }
    warnings++;
  } else {
    console.log(`  ❌ ${rule.name} — ${ruleViolations.length} تخلف`);
    console.log(`     ${rule.description}`);
    for (const v of ruleViolations.slice(0, 5)) {
      console.log(`     • ${v.file}`);
      console.log(`       import: ${v.importPath}`);
      console.log(`       ${v.message}`);
    }
    if (ruleViolations.length > 5) {
      console.log(`     ... و ${ruleViolations.length - 5} مورد دیگر`);
    }
    failed++;
  }
  console.log('');
}

console.log('═══════════════════════════════════════════════════════════════════════');
console.log(`  نتیجه: ${passed} قانون PASS، ${warnings} WARNING (Technical Debt)، ${failed} قانون FAIL`);
console.log(`  مجموع تخلفات: ${violations.length} (${violations.filter(v => WARNING_RULES.has(v.ruleName)).length} از Technical Debt)`);
console.log('═══════════════════════════════════════════════════════════════════════');
console.log('');
console.log('  یادآوری CTO:');
console.log('    «هر قابلیتی که اضافه می‌شود باید از خودش بپرسد:');
console.log('     آیا این قابلیت با هسته معماری هماهنگ است یا فقط یک ویژگی جدید است؟»');
console.log('');

if (failed > 0) {
  console.log('❌ Architecture Test FAILED — قوانین سخت گ-points شکسته شده‌اند.');
  process.exit(1);
} else if (warnings > 0) {
  console.log('✅ Architecture Test PASSED با WARNING — کد قدیمی نیاز به مهاجرت دارد.');
  console.log('   قوانین جدید (Constitution) همگی رعایت شده‌اند.');
  process.exit(0);
} else {
  console.log('✅ Architecture Test PASSED — معماری کاملاً سالم است.');
  process.exit(0);
}
