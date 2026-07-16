
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const API_PORT = Number(process.env.LOCAL_API_PORT || 3000);
const API_TARGET = `http://127.0.0.1:${API_PORT}`;
const DEV_PORT = Number(process.env.VITE_DEV_PORT || 5173);

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['logo.svg', 'pwa-192x192.png', 'pwa-256x256.png', 'pwa-512x512.png', 'pwa-512x512-maskable.png', 'apple-touch-icon.png', 'favicon-32.png', 'fonts/Vazirmatn-wght.woff2'],
      manifest: {
        name: 'NewRay',
        short_name: 'NewRay',
        description: 'سامانه یکپارچه نگهداری، تعمیرات و گردش کار',
        theme_color: '#800020',
        background_color: '#ffffff',
        display: 'standalone',
        orientation: 'any',
        lang: 'fa',
        dir: 'rtl',
        start_url: './',
        scope: './',
        id: './',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-256x256.png', sizes: '256x256', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512x512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: 'index.html',
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        // globPatterns در dev mode خالی می‌شود چون فایل‌های build هنوز تولید نشده‌اند.
        // این الگو فقط در production build معنی دارد.
        globPatterns: process.env.NODE_ENV === 'production'
          ? ['**/*.{js,css,html,ico,png,svg,woff2}']
          : [],
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/rest/') ||
              url.pathname.startsWith('/auth/') ||
              url.pathname.startsWith('/storage/'),
            handler: 'NetworkOnly',
          },
        ],
      },
      devOptions: {
        // SW در dev mode غیرفعال است تا با HMR و CSP تداخل نداشته باشد.
        // فقط در production build فعال می‌شود.
        enabled: false,
        type: 'module',
      },
    }),
  ],  // مسیر مطلق از ریشه تا سرور لیارا درست فایل‌های assets را سرو کند
  base: process.env.VITE_BASE_URL ?? '/',
  server: {
    host: '127.0.0.1',
    port: DEV_PORT,
    proxy: {
      '/health': {
        target: API_TARGET,
        changeOrigin: true,
      },
      '/rest/v1': {
        target: API_TARGET,
        changeOrigin: true,
      },
      '/storage/v1': {
        target: API_TARGET,
        changeOrigin: true,
      },
      '/auth/v1': {
        target: API_TARGET,
        changeOrigin: true,
      },
    },
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, '.'),
      '@inspection': resolve(__dirname, 'features/inspection'),
    },
  },
  build: {
    chunkSizeWarningLimit: 1600,
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    rollupOptions: {
      output: {
        // 🔧 FIX: modulePreload حذف شد — در Vite 6 ناسازگار است
        manualChunks(id) {
          if (!id.includes('node_modules')) {
            if (id.includes('/pages/admin/AdminPanel') || id.includes('/pages/admin/adminConfig') || id.includes('/pages/admin/useAdminLogic')) return 'admin';
            if (id.includes('/features/reports/presets/shift/')) return 'shift-report';
            if (id.includes('/pages/reports/ReportFormDesign')) return 'report-design';
            if (id.includes('/pages/reports/ProductionReportTabs')) return 'production-tabs';
            if (id.includes('/workflowStore')) return 'workflow-store';
            if (id.includes('/services/reportDefinitions')) return 'report-definitions';
            if (id.includes('/config/adminMenu') || id.includes('/pages/admin/adminConfig')) return 'admin-menu';
            return undefined;
          }
          // vendor chunks — با اسلش‌های دقیق برای جلوگیری از تداخل
          // 🔧 FIX: recharts و d3 در chunk جدا نمی‌شوند — circular dependency باعث TDZ error می‌شود
          // Vite خودش مدیریت می‌کند
          // exceljs در chunk جداگانه (چون بزرگ است و فقط برای export استفاده می‌شود)
          if (id.includes('/node_modules/exceljs')) return 'vendor-excel';
          if (id.includes('/node_modules/html2pdf')) return 'vendor-pdf';
          if (id.includes('/node_modules/@google/genai')) return 'vendor-ai';
          if (id.includes('/node_modules/lucide-react')) return 'vendor-icons';
          if (id.includes('/node_modules/react-date-object')) return 'vendor-date';
          if (id.includes('/node_modules/jsqr')) return 'vendor-qr';
          if (id.includes('/node_modules/bcryptjs')) return 'vendor-bcrypt';
          if (id.includes('/lib/rayApi')) return 'vendor-api';
          // بقیه vendor در یک chunk
          return 'vendor';
        },
      },
    },
  },
});
