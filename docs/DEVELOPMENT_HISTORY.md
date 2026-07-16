# تاریخچه توسعه — NewRay-GLM_5.2

> این فایل خلاصه‌ای از مراحل توسعه و اصلاحات اعمال‌شده روی پروژه است.
> برای جزئیات کامل هر مرحله، `docs/archive/worklog-full.md` را ببینید.

---

## مراحل توسعه

### مرحله ۰ — استخراج و آشنایی اولیه
- استخراج `NewRay.rar` و بررسی ساختار
- **۴۵۲ فایل، ~۶۳٬۵۳۵ خط کد TypeScript**
- استک: React 18 + Vite 5 + TypeScript + Tailwind 3 + PostgreSQL
- بک‌اند: API محلی سفارشی (PostgREST-like) در `scripts/local-api-server.mjs`

### مرحله ۱ — بررسی تخصصی (۵ ساب‌اجنت موازی)

#### Task 2 — معماری و ساختار
- مسیریابی متمرکز در `App.tsx` با تطابق ۱۰۰٪ با `MENU_ITEMS`
- کلاینت API سفارشی (`RayApiClient`) سازگار با PostgREST
- الگوی Resolver سه‌گانه برای مهاجرت legacy→dynamic
- **مشکلات**: ~۳٬۰۸۷ خط dead code، `AppContext` god context (۷۸۹ خط)، event bus جهانی با ۱۳+ custom event

#### Task 3 — امنیت
- **۶ ضعف بحرانی** شناسایی شد:
  - CRIT-1: افشای کلیدهای محرمانه در `.env`/`.env.local`
  - CRIT-2: کلید Gemini در باندل فرانت
  - CRIT-3: RLS عملاً غیرفعال (policy `USING(true)`)
  - CRIT-4: نشست JWT بدون امکان invalidation
  - CRIT-5: JWT secret ضعیف + admin/admin پیش‌فرض
  - CRIT-6: `new Function()` در template engine (code injection)
  - CRIT-7: audit trigger شکسته (`changed_by` همیشه `'app-local-user'`)
  - CRIT-8: ErrorBoundary با `localStorage.clear()` مخرب

#### Task 4 — کیفیت کد
- **۱٬۰۵۹ استفاده از `any`** در ۹۲ فایل
- **۲۳۸ `alert()`** در ۵۴ فایل
- **۳۶ god file** (≥۵۰۰ خط)، بزرگ‌ترین: `ReportTemplateDesign.tsx` (۲۲۶۸ خط)
- TS strict mode خاموش + ESLint قوانین بحرانی off
- تنها ۲ فایل تست

#### Task 5 — دیتابیس
- ۷۰ جدول، ۶۳ FK، ۱۶۸ ایندکس، ۵۰ trigger audit
- **مشکلات**: drift بین `schema_full.sql` و migrations، RLS غیرفعال روی `personal_notes`، audit trigger شکسته

#### Task 6 — فرانت‌اند/UX
- code-splitting سراسری با `React.lazy`
- ۸ تم رنگی، فونت Vazirmatn محلی
- **مشکلات**: نشت کلید Gemini در فرانت، ErrorBoundary مخرب، نبود `aria-label`، PWA بدون offline واقعی

### مرحله ۲ — اصلاحات بحرانی (فاز ۱)

#### CRIT-8: ErrorBoundary
- حذف `localStorage.clear()` خودکار
- افزودن دکمه‌های «تلاش مجدد» و «پاکسازی کش»

#### CRIT-6: حذف `new Function()`
- جایگزینی با evaluator امن (tokenizer + recursive-descent parser)
- عملیات مجاز: `+ - * / %`، مقایسه، منطقی، پرانتز، شناسه

#### CRIT-5: enforcement تغییر رمز admin
- نشست با `mustChangePassword` برای رمز پیش‌فرض
- گیت سمت سرور: فقط `/change-password`، `/me`، `/logout` مجاز

#### CRIT-4: invalidation نشست
- endpoint `POST /auth/v1/logout`
- revoke list سرور-side
- لغو توکن قدیمی پس از تغییر رمز

#### CRIT-3: RLS per-user (دو لایه)
- **لایه API**: `perUserScopeSql` برای جداول شخصی
- **لایه DB**: migration `zz_security_hardening_final.sql` با FORCE RLS

#### CRIT-7: audit trigger
- `changed_by` از `current_setting('app.user_id', true)` خوانده می‌شود

#### CORS + CSP + error masking
- هدر CSP + X-Content-Type-Options + X-Frame-Options
- پنهان‌سازی پیام خطای ۵۰۰ با requestId

### مرحله ۳ — بررسی عمیق‌تر (فاز ۲)

#### D1 — موتور داینامیک
- **چالش‌های ذاتی No-Code** شناسایی شد:
  - Schema Evolution بدون snapshot
  - Computed Fields غایب
  - File Upload غایب
  - Repeatable Sections محدود
  - Conditional Required غایب
- **۳ مشکل امنیتی**: نشت password_hash، RPC باز، custom_sql باز

#### D2 — ریشه‌یابی مشکل «ثبت رکوردها»
- **E1**: پنهان‌سازی بیش از حد خطای ۵۰۰
- **E2**: gate `mustChangePassword` به‌اشتباه برای همه فعال (DEFAULT true backfill)
- اصلاح: error handling هوشمند + منطق mustChangePassword هوشمندتر

#### D3 — امنیت باقی‌مانده
- SQL Query Builder خطرناک → migration `zz_exec_read_only_hardening.sql`
- نشت password_hash در `selectOptionsFromTable` → حذف `select('*')`
- حذف `app_users` از `SELECT_OPTIONS_TABLES`

#### D4 — کارایی
- حذف splash delay مصنوعی (۱.۸-۲.۸s → ۵۰۰ms)
- اصلاح `manualChunks` در vite.config.ts
- توقف `useNoteReminders` در tab مخفی

#### D5 — UX/UI
- ۲۳۸ `alert()` نیاز به جایگزینی با toast
- auto-logout بدون هشدار
- PWA بدون offline indicator
- نبود focus trap در مودال‌ها

### مرحله ۴ — رفع خطاهای runtime

#### خطای UUID "Super Admin"
- **علت**: migration `db_integrity_comprehensive` ستون‌های `messages.sender_id`/`receiver_id` را به uuid تبدیل کرده بود
- **اصلاح**: migration `zz_fix_schema_incompatibilities.sql` — برگشت به text
- اسکریپت `db:quick-fix` برای رفع مستقیم

#### خطای entity_id در cartable_items
- **علت**: کد `workflowEngine.ts` ستون‌های `entity_id`/`entity_table` را insert می‌کرد اما در دیتابیس نبودند
- **اصلاح**: migration این ستون‌ها را اضافه کرد

#### خطای duplicate tracking_code
- **علت**: race condition در `get_next_tracking_code`
- **اصلاح**: تابع `get_next_tracking_code_safe` با `INSERT ... ON CONFLICT`

#### خطای UUID در INSERT (personnel_id)
- **علت**: فرانت‌اند کد پرسنلی (مثل "95cxus1") به‌جای UUID می‌فرستاد
- **اصلاح**: تابع `validateWriteValues` در API — مقادیر نامعتبر به null تبدیل می‌شوند

#### خطای null value in column "id"
- **علت**: فرانت‌اند `id="3cvgy98"` (کد کوتاه) می‌فرستاد، `validateWriteValues` آن را null می‌کرد، اما id NOT NULL است
- **اصلاح**: برای ستون‌های با DEFAULT (مثل id)، فیلد حذف می‌شود تا PostgreSQL از `gen_random_uuid()` استفاده کند

#### مشکل رفرش صفحه لاگین
- **علت**: CSP سخت‌گیرانه + Service Worker در dev mode
- **اصلاح**: حذف CSP از `index.html` (به nginx برای production منتقل شد)، غیرفعال کردن SW در dev mode

### مرحله ۵ — ساختاربندی و تمیزکاری

#### پاک‌سازی
- حذف dead code: `constants.ts`, `dbSchema.ts`, `supabaseClient.ts` ریشه، `logo.svg` تکراری
- حذف build cache: `dist/`, `dev-dist/`, `liara/`, `local-storage/`, `scripts/logs/`
- حذف فایل‌های قدیمی: `.env.liara`, `metadata.json`, `package-lock.json`

#### منظم‌سازی
- انتقال راهنماها به `docs/`: `DEPLOY_FIXES.md`, `QUICKSTART.md`, `OFFLINE_GUIDE.md`, `README-security.md`
- بهبود `.gitignore`
- راه‌اندازی git repo با ۲ commit
- `README.md` جدید و تمیز

#### تغییر نام
- `rayno-review` → `NewRay-GLM_5.2`

#### Cursor Rules
- ۱۳ rule در `.cursor/rules/`:
  1. `project-core.mdc` — قراردادهای اصلی
  2. `token-efficiency.mdc` — صرفه‌جویی توکن
  3. `backend-api.mdc` — بک‌اند
  4. `frontend-react.mdc` — فرانت‌اند
  5. `database-migrations.mdc` — دیتابیس
  6. `reports-forms.mdc` — گزارش‌های پویا
  7. `workflow-cartable.mdc` — گردش کار
  8. `deployment-security.mdc` — استقرار
  9. `dynamic-engine-challenges.mdc` — چالش‌های موتور داینامیک
  10. `architecture-patterns.mdc` — الگوهای معماری
  11. `database-architecture.mdc` — معماری دیتابیس
  12. `database-debug.mdc` — دیباگ دیتابیس
  13. (`.cursorrules` — خلاصه برای سازگاری)

---

## آمار نهایی

| متریک | مقدار |
|-------|-------|
| تعداد فایل‌ها | ۴۵۷ |
| حجم کل | ۴.۶MB |
| فایل‌های ریشه | ۲۹ |
| Ruleهای Cursor | ۱۳ |
| Migration‌ها | ۷۷ |
| اصلاحات بحرانی رفع‌شده | ۸ از ۹ |
| چالش‌های مستندشده | ۳۵ (P0-P3) |

---

## موارد به‌تعویق‌افتاده (طبق هماهنگی)

- چرخش کلیدهای محرمانه (دیتابیس محلی است)
- انتقال Gemini API به بک‌اند
- `xlsx@0.18.5` به `exceljs`
- TS strict mode تدریجی
- ۲۳۸ `alert()` به toast
- شکستن god files
- Pagination واقعی در `useServerTable`
- تست E2E

---

## نقشه راه آینده (پیشنهادی)

### فاز ۱ (هفته اول): موتور فرم
1. Schema Snapshotting
2. Computed Fields
3. File Upload
4. GIN Index روی payload

### فاز ۲ (هفته دوم): موتور گزارش
5. Matrix SUM سمت سرور
6. LookupField cache
7. Repeatable Sections
8. Conditional Required

### فاز ۳ (هفته سوم): کارایی
9. AppContext split
10. useServerTable pagination واقعی
11. SmartTable virtualization
12. bundle lazy import xlsx

### فاز ۴ (هفته چهارم): UX
13. جایگزینی alert با toast
14. Auto-logout warning
15. focus trap در مودال‌ها
16. aria-label‌ها

### فاز ۵ (ماه دوم): امنیت
17. Password policy
18. Account lockout
19. Session cookie
20. DROP password column

---

## مرجع

- **worklog کامل**: `docs/archive/worklog-full.md` (۴۰۸KB، ۳۳۱۶ خط)
- **چالش‌ها**: `docs/CHALLENGES_AND_KNOWN_ISSUES.md`
- **اصلاحات**: `docs/DEPLOY_FIXES.md`
- **راهنمای کاربر**: `docs/USER_GUIDE.md`
- **راهنمای دیتابیس**: `docs/DATABASE_LOCAL_SETUP.md`
