/**
 * PM2 — نگه‌داشتن API محلی
 * Usage: pm2 start scripts/pm2-ecosystem.example.cjs && pm2 save
 */
const path = require('path');

module.exports = {
  apps: [
    {
      name: 'newray-api',
      script: 'scripts/local-api-server.mjs',
      cwd: path.join(__dirname, '..'),
      interpreter: 'node',
      instances: 1,
      autorestart: true,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
      },
      // env از .env.local در local-api-server.mjs خوانده می‌شود
    },
  ],
};
