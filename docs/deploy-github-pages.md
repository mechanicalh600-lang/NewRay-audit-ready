# دیپلوی روی GitHub Pages + Supabase Cloud

این مسیر برای **نمایش/demo آنلاین** با Supabase Cloud است — **جایگزین استقرار LAN داخلی نیست**.

برای کارخانه (بدون اینترنت): `docs/deploy-internal.md`

---

## معماری

```
[مرورگر] → GitHub Pages (static dist/)
              ↓ supabase-js
         https://xxxx.supabase.co/rest/v1  (PostgREST)
              ↓ RPC
         login_app_user / change_app_user_password
```

| لایه | LAN (تولید) | Supabase Cloud (Pages) |
|------|-------------|-------------------------|
| فرانت | Nginx + `dist/` | GitHub Pages |
| API | `local-api-server` + JWT | PostgREST + RPC |
| Auth | `/auth/v1/login` | `login_app_user` RPC |
| امنیت | JWT + RBAC + `newray_app` | RLS + migration auth RPC |

---

## پیش‌نیاز Supabase

### ۱) اسکیما و migrationها

در **SQL Editor** Supabase این‌ها را به ترتیب اجرا کنید (یا از dump/migrate پروژه):

1. `supabase/schema_full.sql` — یا migrationهای تجمیعی
2. **`supabase/migrations/supabase_migration_auth_rpc.sql`** — **الزامی برای login روی Cloud**

بدون migration auth، login روی Pages کار نمی‌کند.

### ۲) کاربر admin

```sql
-- اگر seed ندارید: یک کاربر admin با bcrypt
-- یا از scripts/seed-admin.mjs روی DB محلی و سپس sync
```

### ۳) RLS

روی Cloud، anon key در bundle embed می‌شود. برای demo فعلی policies باز (`USING true`) هستند.
برای production واقعی روی Cloud: `README-security.md` و `supabase_migration_rls_hardening.sql`.

---

## GitHub Secrets

**Settings → Secrets and variables → Actions:**

| Secret | مقدار |
|--------|--------|
| `SUPABASE_URL` | `https://xxxx.supabase.co` (بدون `/` آخر) |
| `SUPABASE_ANON_KEY` | کلید **anon public** از Dashboard → API |

بدون این دو secret، workflow `deploy.yml` **fail** می‌شود (عمدی — جلوگیری از deploy بدون DB).

---

## Deploy

Push به `main` یا **Actions → Deploy to GitHub Pages → Run workflow**

آدرس نمونه: **https://mechanicalh600-lang.github.io/newray/**

---

## تفاوت با dev محلی

| مورد | محلی | Cloud |
|------|------|-------|
| `VITE_SUPABASE_URL` | `http://127.0.0.1:5173` | `https://xxx.supabase.co` |
| چک اتصال login | `GET /health` | `SELECT app_settings` |
| Session JWT | `x-session-token` (local API) | **ندارد** — session فقط client-side |
| `/auth/v1/*` | ✅ | ❌ (از RPC استفاده می‌شود) |

کد به‌صورت خودکار با `config/backendMode.ts` مسیر درست را انتخاب می‌کند.

---

## محدودیت‌های Cloud (مهم)

1. **امنیت auth RPC** — `login_app_user` با `SECURITY DEFINER` و grant به `anon` برای demo است؛ با RLS سخت‌تر جایگزین شود.
2. **Edge Functions** — برای auth production-grade روی Cloud، Edge Function توصیه می‌شود (فاز بعد).
3. **Storage** — آپلود فایل روی Cloud نیاز به Supabase Storage bucket دارد (نه `local-storage/`).
4. **Gemini AI** — نیاز به اینترنت و `VITE_GEMINI_API_KEY` در secrets/build env.

---

## چک‌لیست قبل از publish

- [ ] `supabase_migration_auth_rpc.sql` روی پروژه Supabase اجرا شده
- [ ] حداقل یک `app_users` با رمز hash شده وجود دارد
- [ ] Secrets در GitHub تنظیم شده
- [ ] Login روی URL منتشرشده تست شده
- [ ] RLS برای جداول حساس بررسی شده (اگر public demo نیست)
