/**
 * ساخت آیکون‌های PWA از logo.svg — لوگوی برند بدون پس‌زمینه (شفاف)
 * Usage: node scripts/generate-pwa-icons.mjs
 */
import path from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(ROOT, 'public');
const logoPath = path.join(outDir, 'logo.svg');

async function renderLogoIcon(size, { maskable = false } = {}) {
  // لوگوی بزرگ‌تر برای taskbar ویندوز — padding کمتر
  const padding = maskable ? Math.round(size * 0.1) : Math.round(size * 0.03);
  const inner = size - padding * 2;

  const logoPng = await sharp(logoPath)
    .resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();

  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: logoPng, gravity: 'center' }])
    .png()
    .toBuffer();
}

const outputs = [
  { name: 'pwa-192x192.png', size: 192, maskable: false },
  { name: 'pwa-256x256.png', size: 256, maskable: false },
  { name: 'pwa-512x512.png', size: 512, maskable: false },
  { name: 'pwa-512x512-maskable.png', size: 512, maskable: true },
  { name: 'apple-touch-icon.png', size: 180, maskable: false },
];

for (const { name, size, maskable } of outputs) {
  const png = await renderLogoIcon(size, { maskable });
  await sharp(png).toFile(path.join(outDir, name));
  console.log('Wrote', name);
}

const favicon = await renderLogoIcon(32, { maskable: true });
await sharp(favicon).toFile(path.join(outDir, 'favicon-32.png'));
console.log('Wrote favicon-32.png');
