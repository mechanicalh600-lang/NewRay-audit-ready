import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** بارگذاری .env.local (بدون overwrite متغیرهای از قبل ست‌شده) */
export function loadEnvLocal(root = ROOT) {
  const envPath = path.join(root, '.env.local');
  if (!fs.existsSync(envPath)) {
    return { envPath, loaded: false };
  }
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const i = trimmed.indexOf('=');
    if (i <= 0) continue;
    const key = trimmed.slice(0, i).trim();
    let val = trimmed.slice(i + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[key]) process.env[key] = val;
  }
  return { envPath, loaded: true };
}

export function getProjectRoot() {
  return ROOT;
}
