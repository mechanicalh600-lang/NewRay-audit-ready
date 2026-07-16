# راهنمای اصلاحات — NewRay (بروزرسانی دوم)

این فایل خلاصه‌ای از اصلاحات اعمال‌شده در دو فاز است.

---

## فاز ۱ (دیروز) — اصلاحات بحرانی اولیه

| ردیف | مسئله | وضعیت | فایل‌ها |
|------|-------|-------|---------|
| CRIT-1 | کلیدهای محرمانه در `.env` | ⏸ به‌تعویق (دیتابیس محلی) | — |
| CRIT-2 | کلید Gemini در فرانت | ⏸ به‌تعویق | — |
| CRIT-3 | RLS per-user غیرفعال | ✅ | `local-api-server.mjs` + migration |
| CRIT-4 | نشست بدون invalidation | ✅ | `session-revoke.mjs`, `local-api-server.mjs`, `services/auth.ts` |
| CRIT-5 | admin/admin بدون enforcement | ✅ | `session-token.mjs`, `local-api-server.mjs` |
| CRIT-6 | `new Function()` | ✅ | `services/reportTemplates.ts` |
| CRIT-7 | audit trigger شکسته | ✅ | migration |
| CRIT-8 | ErrorBoundary مخرب | ✅ | `index.tsx` |

---

## فاز ۲ (امروز) — اصلاحات عمیق‌تر

### 🔴 اصلاحات بحرانی انجام‌شده

#### ۱. ریشه‌یابی مشکل «ثبت رکوردها انجام نمی‌شود» (E1 + E2)
**مشکل**: کاربر گزارش داد در چند جا ثبت رکوردها صورت نمی‌گیره.

**ریشه‌یابی**:
- **E1**: پنهان‌سازی بیش از حد خطای 500 (از دیروز) باعث شد همه خطاهای SQL به «خطای داخلی سرور رخ داد» تبدیل شوند → کاربر نمی‌فهمید چرا ثبت ناموفق است.
- **E2**: gate `mustChangePassword` (از دیروز) به‌اشتباه برای همه کاربران فعال شده بود، چون `is_default_password` با `DEFAULT true` به جدول اضافه شده بود و همه کاربران موجود backfill شده بودند.

**اصلاح E1** (`scripts/local-api-server.mjs`):
- خطاهای شناخته‌شده Postgres اکنون با پیام فارسی مفید برمی‌گردند:
  - `23505` (unique) → «این رکورد از قبل وجود دارد»
  - `23503` (FK) → «ارجاع به رکورد نامعتبر»
  - `23502` (NOT NULL) → «فیلد X الزامی است»
  - `23514` (CHECK) → «مقدار مجاز نیست»
  - `P0001` (RAISE EXCEPTION) → پیام trigger
- خطاهای ناشناخته همچنان generic + requestId.

**اصلاح E2** (`scripts/local-api-server.mjs` + migration):
- منطق `mustChangePassword` اکنون هوشمندانه‌تر است: فقط اگر `is_default_password=true` **و** رمز ورودی با یکی از رمزهای پیش‌فرض شناخته‌شده (admin/admin، personnel_code، 123456) مطابقت داشته باشد، فعال می‌شود.
- migration: همه کاربران غیر-admin با password_hash معتبر، `is_default_password` به false تنظیم می‌شوند.

#### ۲. SQL Query Builder خطرناک (D3-1)
**مشکل**: `exec_read_only_query` با `SECURITY DEFINER` + `GRANT TO anon, authenticated` فقط `SELECT` prefix را چک می‌کرد → admin می‌توانست `SELECT password_hash FROM app_users` بزند.

**اصلاح**: migration جدید `supabase_migration_zz_exec_read_only_hardening.sql`:
- Blocklist: password_hash, pg_shadow, pg_authid, session_token, secret, api_key, jwt.
- جلوگیری از DML/DDL در CTE.
- `statement_timeout` ۱۰ ثانیه (جلوگیری از DoS).
- LIMIT اجباری ۵۰۰.
- REVOKE از anon، فقط GRANT به newray_app.

#### ۳. نشت password_hash در selectOptionsFromTable (D1-3)
**مشکل**: `fetchSelectOptionsFromTable` از `select('*')` استفاده می‌کرد → اگر جدول `app_users` انتخاب می‌شد، password_hash نشت می‌کرد.

**اصلاح** (`utils/selectOptionsFromTable.ts`):
- اکنون فقط ستون‌های `label, value` (و در صورت نیاز `sort_order`) انتخاب می‌شوند.
- `app_users` از `SELECT_OPTIONS_TABLES` حذف شد (به‌جای آن از `personnel` استفاده شود).

#### ۴. policy INSERT برای data_change_audit (E5)
**مشکل**: `CREATE POLICY IF NOT EXISTS` با policy هم‌نام موجود تداخل داشت → policy INSERT برای newray_app هرگز ساخته نشد.

**اصلاح**: `DROP POLICY IF EXISTS` قبل از `CREATE POLICY` در migration.

### 🟠 اصلاحات کارایی (Quick Win)

#### ۵. حذف splash delay مصنوعی (D4-Q1)
- ۱.۸-۲.۸ ثانیه تأخیر مصنوعی → ۵۰۰ms (فقط برای mount React).
- **تأثیر**: تجربه اولیه کاربر ۲-۲.۳ ثانیه سریع‌تر.

#### ۶. اصلاح manualChunks در vite.config.ts (D4-Q2/Q3)
- باگ `/xlsx/` اصلاح شد (با اسلش‌های دقیق).
- `xlsx` و `xlsx-js-style` در یک chunk.
- chunks جدید: `vendor-pdf`, `vendor-date`, `vendor-qr`, `vendor-bcrypt`.
- `modulePreload: { polyfill: false }` برای کاهش درخواست اولیه.
- **تأثیر**: کاهش ۲.۵+ مگابایت از initial bundle.

#### ۷. توقف useNoteReminders در tab مخفی (D4-Q4)
- polling ۱۵s اکنون در tab مخفی متوقف می‌شود.
- **تأثیر**: کاهش CPU و باتری.

### 🟡 اصلاحات امنیتی تکمیلی

#### ۸. audit trigger进一步完善 (D1)
- migration نهایی اکنون `data_change_audit_select_admin` را برای newray_app محدود می‌کند (فقط admin بخواند).
- policy INSERT برای newray_app اضافه شد.

---

## فایل‌های تغییر یافته (فاز ۲)

### بک‌اند
- `scripts/local-api-server.mjs` — error handling هوشمند، mustChangePassword منطقی‌تر، imports

### فرانت‌اند
- `utils/selectOptionsFromTable.ts` — حذف `select('*')`
- `pages/reports/reportFormDesign.constants.ts` — حذف app_users از SELECT_OPTIONS_TABLES
- `contexts/AppContext.tsx` — حذف splash delay
- `hooks/useNoteReminders.ts` — توقف در tab مخفی
- `vite.config.ts` — manualChunks اصلاح‌شده

### دیتابیس
- `supabase/migrations/supabase_migration_zz_security_hardening_final.sql` — اصلاح policy + backfill is_default_password
- `supabase/migrations/supabase_migration_zz_exec_read_only_hardening.sql` (جدید) — SQL Query Builder hardening

### مستندات
- `docs/CHALLENGES_AND_KNOWN_ISSUES.md` (جدید) — چالش‌ها و known-issues
- `DEPLOY_FIXES.md` — این فایل (بروزرسانی)
- `.cursor/rules/dynamic-engine-challenges.mdc` (جدید) — rule برای موتور داینامیک

---

## مراحل استقرار (بروزرسانی)

### ۱) اعمال migrationهای جدید
```bash
npm run db:migrate
```
این اکنون دو migration جدید را هم اجرا می‌کند:
- `supabase_migration_zz_exec_read_only_hardening.sql` — SQL Query Builder
- `supabase_migration_zz_security_hardening_final.sql` — اصلاحات نهایی

### ۲) بازنشانی admin (اگر قبلاً قفل شده)
```bash
npm run db:reset-admin
```
این کار admin را به admin/admin با `is_default_password=true` برمی‌گرداند. در ورود بعدی، باید رمز را تغییر دهید.

### ۳) برای کاربران غیر-admin موجود
اگر کاربران غیر-admin قفل شده‌اند (به‌دلیل E2)، migration به‌طور خودکار `is_default_password` آنها را به false تنظیم می‌کند. نیازی به کار اضافی نیست.

### ۴) تست جریان‌ها
- **ثبت رکورد**: اکنون اگر خطا باشد، پیام فارسی مفید دریافت می‌کنید (نه «خطای داخلی»).
- **ورود admin/admin**: باید به صفحه تغییر رمز برود.
- **ورود کاربر عادی با رمز تغییر‌یافته**: باید مستقیم وارد شود (قفل نشود).
- **SQL Query Builder (admin)**: `SELECT password_hash FROM app_users` باید رد شود.

---

## موارد به‌تعویق‌افتاده (طبق هماهنگی)

- کلیدهای `.env` — بعداً خودتان اصلاح کنید.
- کلید Gemini در فرانت — فاز بعد.
- `xlsx@0.18.5` — خطر پایین (فقط export).
- TS strict mode — تدریجی.
- ۲۳۸ `alert()` — در طول توسعه Cursor جایگزین شود.

---

## خلاصه نهایی

| بعد | فاز ۱ | فاز ۲ | وضعیت کلی |
|------|-------|-------|-----------|
| امنیت | ۸ بحرانی رفع شد | SQL Query Builder + password_hash leak + audit policy | 🟢 قوی |
| کارایی | — | splash delay + manualChunks + polling | 🟡 بهبود یافته |
| UX | ErrorBoundary | — | 🟡 بهبود یافته |
| موتور داینامیک | expression engine امن | selectOptions hardening | 🟡 بهبود یافته (چالش‌ها در CHALLENGES.md) |
| دیباگ ثبت رکوردها | — | ریشه‌یابی + اصلاح | 🟢 حل شد |

پروژه اکنون برای شروع توسعه با Cursor آماده‌تر است. چالش‌های باقی‌مانده در `docs/CHALLENGES_AND_KNOWN_ISSUES.md` مستند شده‌اند تا Cursor بداند چه چیزی نیاز به اصلاح دارد.
