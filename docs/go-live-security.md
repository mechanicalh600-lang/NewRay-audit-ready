# چک‌لیست Go-Live و Roadmap امنیتی (P0 → P2)

این سند برای استقرار **تولید داخلی (LAN)** با `local-api-server` + PostgreSQL است.

---

## وضعیت پیاده‌سازی (به‌روز)

| اولویت | مورد | وضعیت | فایل/مسیر |
|--------|------|--------|-----------|
| **P0** | JWT session بعد از login | ✅ فعال در `.env.local` |
| **P0** | Table allowlist در REST | ✅ |
| **P0** | RBAC سمت سرور | ✅ |
| **P0** | رمز عبور ≥۸ کاراکتر | ✅ |
| **P0** | نقش DB `newray_app` | ✅ `npm run db:setup-app-role` |
| **P0** | Supabase Cloud auth RPC | ✅ `supabase_migration_auth_rpc.sql` |
| **P1** | Unit test + smoke در CI | ✅ `.github/workflows/ci.yml` |
| **P1** | ESLint در CI | ✅ |
| **P1** | Migration cross-platform | ✅ `apply-all-migrations.mjs` |
| **P1** | deploy-checklist + preflight | ✅ |
| **P2** | RLS per-user با JWT claims | ⏳ فاز بعد | `README-security.md` |

---

## چک‌لیست Go-Live (قابل تیک‌زدن)

### A — دیتابیس

- [ ] PostgreSQL 16+ نصب و `CREATE DATABASE newray`
- [ ] `npm run db:setup` (یا restore + `db:migrate`)
- [ ] `npm run db:seed-admin` (رمز اولیه را در اولین ورود عوض کنید)
- [ ] اجرای `supabase/migrations/supabase_migration_least_privilege_role.sql` و تنظیم رمز `newray_app`
- [ ] `npm run db:audit` بدون خطای critical

### B — متغیرهای محیط سرور (`.env.local` روی API)

```env
POSTGRES_HOST=127.0.0.1
POSTGRES_PORT=5432
POSTGRES_DB=newray
POSTGRES_USER=newray_app
POSTGRES_PASSWORD=<رمز-قوی>

LOCAL_API_PORT=3000
LOCAL_API_KEY=<همان-VITE_SUPABASE_ANON_KEY>
LOCAL_API_JWT_SECRET=<حداقل-۱۶-کاراکتر-تصادفی>
LOCAL_API_REQUIRE_SESSION=true
MIN_PASSWORD_LENGTH=8
```

- [ ] `POSTGRES_USER` ≠ `postgres` در تولید
- [ ] `LOCAL_API_JWT_SECRET` حداقل ۱۶ کاراکتر و محرمانه
- [ ] `LOCAL_API_KEY` با `VITE_API_KEY` در بیلد فرانت یکسان است

### C — بیلد فرانت (`.env.production`)

```env
VITE_API_URL=http://<IP-سرور>
VITE_API_KEY=<کلید-محلی>
VITE_INTERNAL_NETWORK=true
VITE_BASE_URL=/
```

- [ ] `npm run preflight` سبز
- [ ] `npm ci && npm run build` بدون خطا
- [ ] پوشه `dist/` روی سرور کپی شده

### D — API و Nginx

- [ ] API با PM2/NSSM/systemd بالا (`node scripts/local-api-server.mjs`)
- [ ] Nginx: `/` → static، `/rest/v1` `/storage/v1` `/auth/v1` → proxy به `:3000`
- [ ] هدر `x-session-token` از کلاینت عبور کند (پیش‌فرض proxy)
- [ ] فایروال: فقط LAN به پورت 80/443

### E — تست قبل از تحویل

- [ ] `npm run db:smoke` — همه تست‌ها سبز
- [ ] Login با admin → دسترسی به داشبورد
- [ ] Login با کاربر غیر-admin → **رد** نوشتن در `report_definitions` / `app_users`
- [ ] بدون login → فقط `GET app_settings` و `/health` (نه `personnel`)
- [ ] Logout → درخواست‌های بعدی 401

### F — عملیاتی

- [ ] بکاپ روزانه PostgreSQL (`pg_dump`)
- [ ] لاگ خطای API (`scripts/logs/` یا journald)
- [ ] سیاست رمز: حداقل ۸ کاراکتر + تغییر اجباری رمز پیش‌فرض admin

---

## Roadmap P0 → P2 (جزئیات فنی)

### P0 — قبل از go-live (الزامی)

1. **JWT Session**
   - Login → `access_token` + `expires_at`
   - فرانت: هدر `x-session-token` روی همه درخواست‌های API
   - `LOCAL_API_REQUIRE_SESSION=true`

2. **Table allowlist**
   - جدول نامعتبر → HTTP 403
   - جدول جدید: `scripts/lib/allowed-tables.mjs` + migration

3. **RBAC backend**
   - نوشتن در `app_users`, `report_definitions`, `report_templates`, `workflow_definitions`, … → فقط `ADMIN`

4. **Least privilege DB**
   ```powershell
   psql -U postgres -d newray -f supabase/migrations/supabase_migration_least_privilege_role.sql
   # سپس ALTER ROLE newray_app WITH PASSWORD '...';
   ```

### P1 — هفته اول تولید

| اقدام | فایل |
|--------|------|
| TLS/HTTPS در Nginx | `scripts/nginx-internal.example.conf` |
| Rate limit در Nginx (`limit_req`) | nginx config |
| Smoke test در CI با Postgres service | `.github/workflows/ci.yml` |
| ESLint در CI | `package.json` |
| Auth روی storage upload (غیر public) | ✅ در API |

### P2 — مقیاس و hardening

| اقدام | توضیح |
|--------|--------|
| Supabase Auth یا JWT → `SET ROLE` | RLS per-user واقعی |
| Redis rate limit | multi-instance API |
| E2E Playwright | login + CRUD smoke |
| Secret scanning | GitHub Advanced Security |
| Audit log مرکزی | `system_logs` + SIEM |

---

## عیب‌یابی سریع

| علامت | علت محتمل | راه‌حل |
|--------|-----------|--------|
| 401 «نشست الزامی» | JWT فعال، token منقضی/ندارد | دوباره login |
| 403 «جدول مجاز نیست» | جدول در allowlist نیست | `allowed-tables.mjs` |
| 403 «فقط مدیر» | کاربر USER روی design | login با ADMIN |
| API با postgres | `POSTGRES_USER` پیش‌فرض | `newray_app` |
| CORS / header | Nginx هدر را حذف می‌کند | `proxy_set_header x-session-token $http_x_session_token` |

---

## مراجع

- استقرار LAN: `docs/deploy-internal.md`
- RLS: `README-security.md`
- Nginx نمونه: `scripts/nginx-internal.example.conf`
- Smoke test: `npm run db:smoke`
