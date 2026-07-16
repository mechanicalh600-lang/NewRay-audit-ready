#!/usr/bin/env node
/**
 * ساخت فایل زیپ تحویلی برای اجرای محلی
 *
 * شامل: همه کد منبع + package.json + docs + .env.local.example
 * مستثنی: node_modules, dist, .git, .env.local, فایل‌های زیپ قبلی
 *
 * Usage: node scripts/build-release-zip.mjs [output-name]
 */
import { createWriteStream, existsSync, statSync, readdirSync } from 'fs';
import { join, relative, dirname } from 'path';
import { fileURLToPath } from 'url';
import archiver from 'archiver';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const OUTPUT_NAME = process.argv[2] || `NewRay-RC4-release-${new Date().toISOString().slice(0, 10)}.zip`;
const OUTPUT_PATH = join(ROOT, OUTPUT_NAME);

const EXCLUDE_DIRS = new Set([
  'node_modules', 'dist', 'dev-dist', '.git', 'coverage', 'logs',
  'local-storage', 'liara', '.vite', '.cache', '.parcel-cache',
]);

const EXCLUDE_FILES = new Set([
  '.env.local', '.env.production', '.env.liara', '.env.production.example',
  'npm-debug.log', 'yarn-error.log', 'package-lock.json',
]);

function shouldExclude(name, isDir) {
  if (isDir && EXCLUDE_DIRS.has(name)) return true;
  if (!isDir) {
    if (EXCLUDE_FILES.has(name)) return true;
    if (name.startsWith('.env') && name !== '.env.local.example' && name !== '.env.example') return true;
    if (name.endsWith('.zip')) return true;
    if (name.endsWith('.log')) return true;
    if (name.endsWith('.tmp') || name.endsWith('.bak')) return true;
  }
  return false;
}

function zipPath(fullPath) {
  return relative(ROOT, fullPath).replace(/\\/g, '/');
}

function* walk(dir) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (shouldExclude(entry.name, true)) continue;
      yield* walk(fullPath);
    } else if (entry.isFile()) {
      if (shouldExclude(entry.name, false)) continue;
      yield fullPath;
    }
  }
}

// ساخت archive
const output = createWriteStream(OUTPUT_PATH);
const archive = archiver('zip', { zlib: { level: 9 } });

let fileCount = 0;
let totalSize = 0;

output.on('close', () => {
  const outSize = statSync(OUTPUT_PATH).size;
  console.log('');
  console.log('═══════════════════════════════════════════════════════');
  console.log('  ✅ فایل زیپ تحویلی ساخته شد');
  console.log('═══════════════════════════════════════════════════════');
  console.log(`  📦 فایل:        ${OUTPUT_NAME}`);
  console.log(`  📁 تعداد فایل: ${fileCount}`);
  console.log(`  📊 حجم اصلی:   ${(totalSize / 1024 / 1024).toFixed(2)} MB`);
  console.log(`  🗜️  حجم زیپ:    ${(outSize / 1024 / 1024).toFixed(2)} MB`);
  console.log(`  📍 مسیر:        ${OUTPUT_PATH}`);
  console.log('');
  console.log('  دستورالعمل اجرا:');
  console.log('    1. فایل زیپ را در یک پوشه extract کنید');
  console.log('    2. npm install');
  console.log('    3. cp .env.local.example .env.local  (و ویرایش مقادیر)');
  console.log('    4. npm run db:setup  (اگر دیتابیس جدید)');
  console.log('    5. npm run db:seed-admin');
  console.log('    6. npm run dev:stack');
  console.log('    7. مرورگر: http://127.0.0.1:5173');
  console.log('');
  console.log('  فایل START_HERE.md را برای راهنمای کامل بخوانید.');
  console.log('═══════════════════════════════════════════════════════');
});

archive.on('error', (err) => {
  console.error('❌ خطا در ساخت زیپ:', err);
  process.exit(1);
});

archive.on('warning', (err) => {
  if (err.code !== 'ENOENT') console.warn('⚠️  warning:', err.message);
});

archive.pipe(output);

for (const filePath of walk(ROOT)) {
  const rel = zipPath(filePath);
  if (!rel) continue;
  // بررسی نهایی امنیتی
  if (rel.includes('node_modules/') || rel.startsWith('dist/') || rel.startsWith('.git/')) continue;
  if (rel === '.env.local') continue;
  archive.file(filePath, { name: rel });
  fileCount++;
  totalSize += statSync(filePath).size;
}

archive.finalize();
