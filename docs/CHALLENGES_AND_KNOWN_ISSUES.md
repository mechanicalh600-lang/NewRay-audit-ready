# چالش‌ها و مسائل شناخته‌شده — NewRay

> این فایل خلاصه‌ای از مشکلات شناسایی‌شده در بررسی عمیق دوم است.
> برای توسعه با Cursor، این فایل را به‌عنوان مرجع «چه کارهایی نباید بکنی» و «چه چیزی نیاز به اصلاح دارد» بخوانید.

---

## 🔴 بحرانی (P0) — باید قبل از شروع توسعه فعال رفع شوند

### ۱. موتور فرم داینامیک — Schema Snapshotting غایب
**مشکل**: وقتی ادمین یک فیلد را در فرم داینامیک حذف/تغییر می‌دهد، رکوردهای قدیمی با schema جدید رندر می‌شوند → داده شکسته یا گم‌شده.
**محل**: `services/reportDefinitions.ts`, `services/dynamicReports.ts`, `services/entityFormRuntime.ts`
**راه‌حل**: هر نسخه از schema باید snapshot شود. وقتی رکورد ثبت می‌شود، `schema_version` و خود schema در `report_records.schema_snapshot` ذخیره شود. رندر همیشه با snapshot مربوطه.
**اولویت**: قبل از اینکه ادمین شروع به تغییر فرم‌ها کند.

### ۲. موتور فرم — Computed Fields غایب
**مشکل**: هیچ مکانیزمی برای فیلد محاسباتی (A + B = C، یا IF(X, Y, Z)) در form_schema وجود ندارد.
**محل**: `services/reportDefinitions.ts`, `components/DynamicFormRenderer.tsx`
**راه‌حل**: افزودن `computed: { expression: string, dependsOn: string[] }` به ReportFieldSchema. از `evaluateTemplateExpression` (که دیروز امن شد) استفاده شود.
**اولویت**: بالا — ادمین به‌زودی این نیاز را خواهد داشت.

### ۳. موتور فرم — File Upload غایب
**مشکل**: فرم پویا از type=file پشتیبانی نمی‌کند. در یک CMMS صنعتی، ضمیمه (عکس، PDF، فنی) حیاتی است.
**محل**: `components/DynamicFormRenderer.tsx`, `services/entityFormRuntime.ts`
**راه‌حل**: افزودن type `file` با config (accept, multiple, maxSize). upload به storage bucket.
**اولویت**: بالا.

### ۴. موتور فرم — Repeatable Sections محدود
**مشکل**: فقط string list پشتیبانی می‌شود (نه structured). مثلاً «لیست قطعات» با (نام، تعداد، واحد) ممکن نیست.
**محل**: `components/DynamicFormRenderer.tsx`
**راه‌حل**: type `repeatable_section` با sub-schema.
**اولویت**: متوسط.

### ۵. موتور فرم — Conditional Required غایب
**مشکل**: نمی‌توان گفت «فیلد X اگر Y=true باشد required است».
**محل**: `utils/validateDynamicForm.ts`, `components/DynamicFormRenderer.tsx`
**راه‌حل**: افزودن `requiredIf: { field: string, op: string, value: any }`.
**اولویت**: متوسط.

### ۶. موتور گزارش — Matrix SUM سمت کلاینت
**مشکل**: برای گزارش‌های matrix، تا ۱۰۰۰۰ ردیف fetch می‌شود و reduce سمت کلاینت انجام می‌شود → memory و N+1.
**محل**: `services/dynamicReports.ts`, `services/reportDefinitions.ts`
**راه‌حل**: aggregation سمت سرور (RPC یا view).
**اولویت**: بالا اگر گزارش‌های matrix پراستفاده هستند.

### ۷. موتور گزارش — LookupField بدون cache مشترک
**مشکل**: در فرم با ۱۰ lookup field، ۱۰ request جداگانه به DB → N+1.
**محل**: `components/LookupField.tsx`, `hooks/useMasterTableOptions.ts`
**راه‌حل**: cache مشترک در Context یا TanStack Query.
**اولویت**: متوسط.

### ۸. دیتابیس — GIN Index روی report_records.payload غایب
**مشکل**: query روی فیلدهای داینامیک (در jsonb) کند است.
**محل**: migration جدید.
**راه‌حل**: `CREATE INDEX idx_report_records_payload_gin ON report_records USING GIN (payload);`
**اولویت**: بالا اگر گزارش‌های زیادی دارید.

---

## 🟠 بالا (P1) — باید در ۲ ماه اول رفع شوند

### ۹. امنیت — Password Policy ضعیف
- `MIN_PASSWORD_LENGTH=8` بدون complexity/history.
- **راه‌حل**: افزایش به ۱۰ + complexity (uppercase, digit, special) + password history (جدول `password_history`).
- **محل**: `scripts/lib/password-auth.mjs`, `services/auth.ts`.

### ۱۰. امنیت — Account Lockout غایب
- rate limit ۶۰/min برای auth — برای brute-force کافی نیست.
- **راه‌حل**: lockout بعد از ۵ تلاش ناموفق → unlock با admin یا timeout ۱۵ دقیقه.
- **محل**: `scripts/local-api-server.mjs`, `scripts/lib/rate-limit-store.mjs`.

### ۱۱. امنیت — Session در localStorage (XSS risk)
- با CSP `unsafe-inline`، هر XSS توکن را سرقت می‌کند.
- **راه‌حل**: HttpOnly + SameSite=Strict cookie (نیازمند تغییر معماری).
- **محل**: `utils/sessionToken.ts`, `services/auth.ts`, `scripts/local-api-server.mjs`.

### ۱۲. امنیت — fallback plain-text در verifyPassword
- اگر `password_hash` خالی باشد، `text === row.password`.
- **راه‌حل**: حذف fallback + `DROP COLUMN password` پس از مهاجرت کامل.
- **محل**: `scripts/lib/password-auth.mjs`, `supabase/migrations/supabase_migration_auth_rpc.sql`.

### ۱۳. کارایی — AppContext god context (789 خط)
- هر تغییر در darkMode/snow → re-render سراسری.
- **راه‌حل**: split به AuthContext, UIContext, SessionContext, PermissionsContext.
- **محل**: `contexts/AppContext.tsx`.

### ۱۴. کارایی — useServerTable در واقع server-side نیست
- تا ۱۵۰۰۰ ردیف یک‌باره fetch می‌کند.
- **راه‌حل**: pagination واقعی با limit/offset/count=exact.
- **محل**: `hooks/useServerTable.ts`.

### ۱۵. کارایی — SmartTable بدون virtualization
- با ۱۰۰۰+ ردیف کند می‌شود.
- **راه‌حل**: virtual scrolling (react-window یا custom).
- **محل**: `components/SmartTable.tsx`.

### ۱۶. UX — ۲۳۸ alert() به‌جای toast
- **راه‌حل**: جایگزینی با `utils/feedback.ts` یکپارچه (toast).
- **محل**: ۵۴ فایل (grep `alert(`).

### ۱۷. UX — Auto-logout بدون هشدار
- کاربر ناگهانی خارج می‌شود → از دست رفتن داده فرم.
- **راه‌حل**: warning ۱ دقیقه قبل + countdown + «ادامه نشست» button.
- **محل**: `contexts/AppContext.tsx`, `App.tsx`.

### ۱۸. UX — PWA بدون offline indicator
- **راه‌حل**: `<OfflineBanner>` + update notification.
- **محل**: `index.tsx`, `components/PwaInstallButton.tsx`.

### ۱۹. UX — نبود focus trap در ۱۲+ مودال
- **راه‌حل**: FocusTrap component یا کتابخانه.
- **محل**: `components/ConfirmModal.tsx`, `FeedbackModal.tsx`, etc.

### ۲۰. UX — SmartTable double-click برای ویرایش (نامناسب لمسی)
- **راه‌حل**: single tap + action button.
- **محل**: `components/SmartTable.tsx`.

---

## 🟡 متوسط (P2) — در طول توسعه رفع شوند

### ۲۱. موتور فرم — Per-field permissions غایب
- نمی‌توان گفت «فیلد X فقط برای admin قابل ویرایش».
- **راه‌حل**: `permissions: { edit: 'admin', view: '*' }`.

### ۲۲. موتور فرم — Multi-condition visibility
- فقط equality (`showIf: { field: 'x', value: 'y' }`).
- **راه‌حل**: `showIf: { and: [...] }` / `{ or: [...] }`.

### ۲۳. موتور گزارش — Print/PDF rasterize (نه vector)
- خروجی چاپی pixelated.
- **راه‌حل**: migrate به PDF vector (pdfkit یا jsPDF + html2canvas بهتر).

### ۲۴. کارایی — bundle ۴ مگابایت
- `vendor-xlsx` ۱.۳۷MB روی critical path.
- **راه‌حل**: lazy import xlsx (فقط وقتی export لازم است).

### ۲۵. کارایی — nginx فشرده‌سازی ندارد
- **راه‌حل**: `gzip on; gzip_types text/css application/javascript application/json;`

### ۲۶. کارایی — nginx HTTP/1.1
- **راه‌حل**: `http2 on;` (نیازمند TLS).

### ۲۷. UX — نبود aria-label روی دکمه‌های آیکن‌محور
- **راه‌حل**: افزودن aria-label به همه دکمه‌های آیکن.

### ۲۸. UX — نبود skeleton loader
- **راه‌حل**: SkeletonCard (موجود در features/inspection) را به components/ منتقل کنید.

### ۲۹. UX — نبود global search (Ctrl+K)
- **راه‌حل**: Command palette.

### ۳۰. UX — نبود keyboard shortcut
- **راه‌حل**: Ctrl+S (save), Ctrl+N (new), Esc (close modal).

### ۳۱. UX — nboid breadcrumb
- **راه‌حل**: Breadcrumb component در Layout.

### ۳۲. UX — prefers-color-scheme رعایت نشده
- **راه‌حل**: در init، اگر `prefers-color-scheme: dark` و کاربر جدید است، darkMode=true.

### ۳۳. UX — ChatAssistant با مدل اشتباه
- `gemini-3-flash-preview` → `gemini-2.0-flash` یا `gemini-1.5-flash`.
- **محل**: `components/ChatAssistant.tsx`.

### ۳۴. UX — number formatting ناهماهنگ
- بعضی جاها فارسی، بعضی لاتین.
- **راه‌حل**: helper `formatNumber(n, { locale: 'fa' })`.

### ۳۵. UX — localStorage.setItem در هر mousemove
- **راه‌حل**: throttle به ۳۰ ثانیه.
- **محل**: `contexts/AppContext.tsx`.

---

## 🟢 پایین (P3) — زمان‌بر هستند

- TS strict mode تدریجی فعال شود.
- `xlsx@0.18.5` به `exceljs` مهاجرت.
- DROP ستون `app_users.password` پس از تأیید مهاجرت کامل.
- partitioning جدول‌های audit بزرگ.
- i18n scaffold برای خروج فارسی از کامپوننت‌ها.
- تست واحد/E2E (پوشش فعلی نزدیک صفر).

---

## 🔧 برای Cursor: الگوهای ممنوعه

این الگوها را در توسعه جدید **هرگز** استفاده نکنید:

1. ❌ `eval()`, `new Function()`, `dangerouslySetInnerHTML`
2. ❌ `select('*')` از `app_users` (نشت password_hash)
3. ❌ SQL با string concatenation (همیشه parameterized)
4. ❌ `alert()`, `window.confirm()` (به‌جای آن `utils/feedback.ts`)
5. ❌ `localStorage.setItem` در هر event (throttle کنید)
6. ❌ `setInterval` بدون cleanup در useEffect
7. ❌ polling بدون توقف در tab مخفی (`document.visibilityState` چک کنید)
8. ❌ فایل > ۵۰۰ خط بدون شکستن (god file)
9. ❌ `any` در TypeScript (نوع مشخص بنویسید)
10. ❌ رنگ هاردکد (از CSS variables استفاده کنید)

## ✅ برای Cursor: الگوهای توصیه‌شده

1. ✅ برای expression: `evaluateTemplateExpression` از `services/reportTemplates.ts`
2. ✅ برای SQL identifier: `quoteId()` + `assertSafeIdent()`
3. ✅ برای password: `hashPassword()` از `scripts/lib/password-auth.mjs`
4. ✅ برای session: `sessionAuthHeaders()` از `utils/sessionToken.ts`
5. ✅ برای fetch: `api` از `apiClient.ts` (نه fetch مستقیم)
6. ✅ برای feedback: `utils/feedback.ts`
7. ✅ برای تاریخ شمسی: `utils` (getShamsiDate, getTime)
8. ✅ برای جدول: `SmartTable` (نه HTML table دستی)
9. ✅ برای فرم پویا: `DynamicFormRenderer`
10. ✅ lazy import صفحات در `App.tsx`

---

## 📋 نقشه راه پیشنهادی برای Cursor

### فاز ۱ (هفته اول): رفع P0 موتور فرم
1. Schema Snapshotting (شماره ۱)
2. Computed Fields (شماره ۲)
3. File Upload (شماره ۳)
4. GIN Index (شماره ۸)

### فاز ۲ (هفته دوم): رفع P0 + P1 موتور گزارش
5. Matrix SUM سمت سرور (شماره ۶)
6. LookupField cache (شماره ۷)
7. Repeatable Sections (شماره ۴)
8. Conditional Required (شماره ۵)

### فاز ۳ (هفته سوم): بهبود کارایی
9. AppContext split (شماره ۱۳)
10. useServerTable pagination واقعی (شماره ۱۴)
11. SmartTable virtualization (شماره ۱۵)
12. bundle lazy import xlsx (شماره ۲۴)

### فاز ۴ (هفته چهارم): بهبود UX
13. جایگزینی alert با toast (شماره ۱۶)
14. Auto-logout warning (شماره ۱۷)
15. focus trap در مودال‌ها (شماره ۱۹)
16. aria-label‌ها (شماره ۲۷)

### فاز ۵ (ماه دوم): امنیت + باقی P1/P2
17. Password policy (شماره ۹)
18. Account lockout (شماره ۱۰)
19. Session cookie (شماره ۱۱)
20. DROP password column (شماره ۱۲)

برای هر فاز، ابتدا فایل مرتبط در `@docs/CHALLENGES_AND_KNOWN_ISSUES.md` (همین فایل) را به Cursor نشان دهید تا با قراردادها آشنا شود.

---

## 📌 نکات اضافی از تحلیل دیپ‌سیک (فاز ۴)

### معماری
- **Repository Pattern / DAO**: وابستگی مستقیم به Supabase در services، تغییر backend را دشوار می‌کند. پیشنهاد: لایه انتزاعی داده.
- **Zustand برای workflow state**: Context API برای وضعیت پیچیده workflow ممکن است کند باشد.
- **Container/Presentational pattern**: برای شکستن کامپوننت‌های بزرگ.

### کیفیت کد
- **۱۰۵۹ `any`**: باید با نوع مشخص جایگزین شوند (تدریجی).
- **React.memo و useCallback**: صفر استفاده در کل پروژه — باید روی کامپوننت‌های سنگین اعمال شود.
- **تکرار الگوی فرم/جدول**: باید کامپوننت جنریک ساخته شود.

### امنیت
- **اعتبارسنجی ورودی UUID در API**: ✅ اضافه شد (تابع `validateFilterValues` در `local-api-server.mjs`).
- **DOMPurify برای XSS**: پروژه ۰ `dangerouslySetInnerHTML` دارد، پس ضروری نیست.
- **Sentry یا لاگ متمرکز**: برای production توصیه می‌شود.

### کارایی
- **useServerTable pagination واقعی نیست**: ✅ شناسایی شد. `maxRows=15000` و `setPage=noop`. نیاز به refactor دارد.
- **select('*') در services**: باید فقط فیلدهای لازم انتخاب شوند. ✅ برای app_users اصلاح شد.
- **Pagination در SmartTable**: با داده زیاد کند می‌شود (نیاز به virtualization).

### UX
- **راهنمای کاربر (Tour/Onboarding)**: ✅ فایل `docs/USER_GUIDE.md` ساخته شد. راهنمای inline (react-joyride) هنوز نیست.
- **دکمه بازگشت**: useBackNavigation وجود دارد اما ممکن است کامل نباشد.
- **پیام خطای کاربرپسند**: ✅ اصلاح شد (خطاهای Postgres اکنون فارسی و واضح).

### مستندات و آمادگی
- **راهنمای کاربری**: ✅ `docs/USER_GUIDE.md` ساخته شد.
- **تست E2E**: هنوز نیست (Cypress/Playwright توصیه می‌شود).
- **استراتژی backup**: در `docs/deploy-checklist.md` مستند شده اما اسکریپت خودکار نیست.

---

## اولویت‌بندی نهایی (بروزرسانی‌شده)

| اولویت | عنوان | وضعیت |
|--------|-------|-------|
| ۱ | رفع خطای UUID "Super Admin" | ✅ انجام شد (messages به text برگشت + validateFilterValues) |
| ۲ | اعتبارسنجی ورودی‌ها در API | ✅ انجام شد (validateFilterValues + column type cache) |
| ۳ | رفع خطای entity_id در cartable_items | ✅ انجام شد (migration) |
| ۴ | رفع duplicate tracking_code | ✅ انجام شد (get_next_tracking_code_safe) |
| ۵ | راهنمای کاربری | ✅ انجام شد (USER_GUIDE.md) |
| ۶ | شکستن کامپوننت‌های بزرگ | ⏳ نیازمند Cursor (تدریجی) |
| ۷ | حذف any | ⏳ نیازمند Cursor (تدریجی) |
| ۸ | Pagination واقعی در useServerTable | ⏳ نیازمند Cursor |
| ۹ | React.memo روی کامپوننت‌های سنگین | ⏳ نیازمند Cursor |
| ۱۰ | تست E2E | ⏳ نیازمند Cursor (Cypress/Playwright) |
