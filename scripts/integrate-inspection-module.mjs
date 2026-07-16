/**
 * کپی ماژول CheckList به features/inspection و بازنویسی importها
 * Usage: node scripts/integrate-inspection-module.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.resolve('E:/CheckList');
const DEST = path.join(ROOT, 'features', 'inspection');

const COPY = [
  'components',
  'hooks',
  'data',
  'services',
  'types.ts',
  'utils.ts',
  'App.tsx',
];

const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', 'liara']);

function walkCopy(rel) {
  const from = path.join(SRC, rel);
  const to = path.join(DEST, rel);
  if (!fs.existsSync(from)) {
    console.warn('skip missing', rel);
    return;
  }
  const stat = fs.statSync(from);
  if (stat.isDirectory()) {
    fs.mkdirSync(to, { recursive: true });
    for (const ent of fs.readdirSync(from, { withFileTypes: true })) {
      if (SKIP_DIRS.has(ent.name)) continue;
      walkCopy(path.join(rel, ent.name));
    }
    return;
  }
  if (!/\.(tsx?|css)$/.test(from)) return;
  fs.mkdirSync(path.dirname(to), { recursive: true });
  let text = fs.readFileSync(from, 'utf8');
  text = text.replace(/from '@\//g, "from '@inspection/");
  text = text.replace(/import '@\//g, "import '@inspection/");
  fs.writeFileSync(to, text);
  console.log('copied', rel);
}

if (!fs.existsSync(SRC)) {
  console.error('CheckList not found at', SRC);
  process.exit(1);
}

if (fs.existsSync(DEST)) {
  fs.rmSync(DEST, { recursive: true, force: true });
}
fs.mkdirSync(DEST, { recursive: true });

for (const item of COPY) walkCopy(item);

// App.tsx → InspectionModule.tsx
const appPath = path.join(DEST, 'App.tsx');
if (fs.existsSync(appPath)) {
  let app = fs.readFileSync(appPath, 'utf8');
  app = app.replace('export const App:', 'export const InspectionModule:');
  app = app.replace('export default App', 'export default InspectionModule');
  fs.writeFileSync(path.join(DEST, 'InspectionModule.tsx'), app);
  fs.unlinkSync(appPath);
}

console.log('Done → features/inspection');
