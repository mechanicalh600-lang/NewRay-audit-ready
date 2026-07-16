# چک‌لیست نصب روی سرور — رای‌نو

پس از اتمام توسعه، این مراحل را **به ترتیب** روی سرور داخلی (LAN) انجام دهید.

---

## A — آماده‌سازی روی PC توسعه (یک بار)

```powershell
cd E:\NewRay
npm ci
npm run preflight          # typecheck + test + build
```

- [ ] `preflight` بدون خطا
- [ ] `.env.production` از `.env.production.example` (IP واقعی سرور)

---

## B — نرم‌افزار روی سرور

| نرم‌افزار | نسخه |
|-----------|------|
| Node.js | 20 LTS |
| PostgreSQL | 16+ |
| Nginx یا IIS | reverse proxy |
| PM2 یا NSSM | نگه‌داشتن API |

---

## C — دیتابیس (روی سرور)

```powershell
# .env.local با POSTGRES_PASSWORD و ...
npm run db:setup:production    # schema + migrations + admin
npm run db:setup-app-role      # نقش newray_app
npm run db:audit               # بدون خطای critical
```

- [ ] کاربر bootstrap: `admin` / `admin` (تغییر رمز در اولین ورود)
- [ ] `POSTGRES_USER=newray_app` در env API (نه postgres)

---

## D — env سرور API (`.env.local`)

**الگوی کامل:** `.env.local.example` در ریشهٔ پروژه (CORS، Redis، PgBouncer، pool، storage buckets).

```env
POSTGRES_HOST=127.0.0.1
POSTGRES_PORT=5432
POSTGRES_DB=newray
POSTGRES_USER=newray_app
POSTGRES_PASSWORD=<رمز-newray_app>

LOCAL_API_PORT=3000
LOCAL_API_KEY=<کلید-محلی>
LOCAL_API_JWT_SECRET=<حداقل-۱۶-کاراکتر-تصادفی>
LOCAL_API_REQUIRE_SESSION=true
LOCAL_API_CORS_ORIGIN=https://newray.local
# LOCAL_API_REDIS_URL=redis://127.0.0.1:6379
MIN_PASSWORD_LENGTH=8
```

- [ ] برای ~500 کاربر: PgBouncer — `docs/pgbouncer.example.ini` و `POSTGRES_PORT=6432`

- [ ] PostgreSQL فقط روی `127.0.0.1` listen می‌کند
- [ ] پورت 3000 فقط localhost

---

## E — بیلد و کپی فرانت

`.env.production`:

```env
VITE_API_URL=http://192.168.x.x
VITE_API_KEY=<همان-LOCAL_API_KEY>
VITE_INTERNAL_NETWORK=true
VITE_BASE_URL=/
```

```powershell
npm ci
npm run build
# کپی dist/ به سرور (مثلاً C:\inetpub\newray\dist)
```

---

## F — Nginx / IIS

از `scripts/nginx-internal.example.conf` استفاده کنید:

- [ ] `/` → static `dist/`
- [ ] `/rest/v1` `/auth/v1` `/storage/v1` `/health` → proxy `:3000`
- [ ] `client_max_body_size 50M` برای آپلود
- [ ] (توصیه) HTTPS — بلوک comment در همان فایل

---

## G — API همیشه روشن

```powershell
# نمونه PM2: scripts/pm2-ecosystem.example.cjs
pm2 start scripts/pm2-ecosystem.example.cjs
pm2 save
```

یا Windows: NSSM / Task Scheduler → `node scripts/local-api-server.mjs`

---

## H — تست نهایی

```powershell
npm run db:smoke
```

از PC دیگر در LAN:

- [ ] `http://IP/` → لاگین
- [ ] تنظیمات نرم‌افزار ذخیره می‌شود
- [ ] داشبورد + یک دستور کار + یک گزارش
- [ ] logout → 401 روی API

---

## I — عملیات

- [ ] بکاپ روزانه: `scripts/backup-db.ps1`
- [ ] لاگ API
- [ ] فایروال: فقط LAN به 80/443

---

## مراجع

- [`deploy-internal.md`](deploy-internal.md) — جزئیات
- [`go-live-security.md`](go-live-security.md) — امنیت
