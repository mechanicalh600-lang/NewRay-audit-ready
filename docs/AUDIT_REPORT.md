# گزارش ممیزی جامع — NewRay-GLM_5.2

> **ممیز**: تیم تخصصی (۴ کارشناس ارشد: امنیت، کارایی/کد، دیتابیس، CMMS)
> **تاریخ**: بر اساس کد واقعی پروژه (نسخه ۳.۰.۰)
> **حجم پروژه**: ۲۴۸ فایل TS/TSX، ۶۳٬۱۹۶ LOC، ۷۷ migration، ۷۳+ جدول

---

## ۱. خلاصه اجرایی

NewRay-GLM_5.2 یک سامانه CMMS/EAM صنعتی فارسی (RTL) با معماری Feature-based و بک‌اند محلی سفارشی (PostgREST-like) است. پروژه **پایه معماری قوی** دارد (لایه‌بندی تمیز، expression engine امن، lazy loading سراسری، allowlist جداول)، اما **چند ضعف بحرانی** وجود دارد که پیش از بهره‌برداری تولیدی باید رفع شوند.

### رتبه‌بندی کلی

| بعد | رتبه (از ۱۰) | وضعیت |
|------|-------------|-------|
| امنیت | **۶.۵** | 🟠 بالا — ۳ آسیب‌پذیری Critical |
| کارایی | **۶.۰** | 🟠 متوسط — Quick Win‌ها قابل ارتقا به ۸ |
| دیتابیس | **۴.۵** | 🔴 ضعیف — RLS تئاتر، drift شدید |
| پوشش CMMS | **۶.۰** | 🟠 متوسط — ۴۰٪ ماژول‌ها کامل، ۵۹٪ قابلیت‌ها غایب |
| **کلی** | **۵.۷** | 🟠 **قابل قبول با اصلاحات فوری** |

### رأی نهایی: 🔴 NO-GO (تا رفع ۷ مورد P0)

پروژه نباید به production برود تا زمانی که ۷ مورد بحرانی (۳ Critical امنیتی + ۲ Critical دیتابیس + ۲ Critical CMMS) رفع شوند. پس از رفع، ریسک به ~۳.۵ کاهش می‌یابد و آماده استقرار pilot است.

---

## ۲. استک فنی واقعی (نه حدس)

| دسته | فناوری | نسخه | وضعیت |
|------|--------|------|-------|
| فریم‌ورک | React | 18.2.0 | ✅ مدرن |
| زبان | TypeScript | 5.2.2 | ✅ (اما strict خاموش) |
| ابزار ساخت | Vite | 5.1.6 | ✅ سریع |
| مسیریابی | react-router-dom | 6.22.3 | ✅ HashRouter |
| استایل | Tailwind CSS | 3.4.19 | ✅ |
| آیکن‌ها | lucide-react | 0.344.0 | ✅ |
| چارت‌ها | recharts | 2.12.3 | ✅ |
| بک‌اند | API محلی سفارشی (pg) | — | ✅ PostgREST-like |
| دیتابیس | PostgreSQL | 16+ | ✅ |
| PWA | vite-plugin-pwa | 1.3.0 | ✅ |
| احراز هویت | JWT سفارشی + bcrypt | — | ✅ |
| PDF | html2pdf.js | 0.10.1 | ⚠️ rasterize |
| Excel | xlsx + xlsx-js-style | 0.18.5 | ⚠️ آسیب‌پذیر |
| QR | jsqr | 1.4.0 | ✅ |
| AI | @google/genai | * | ⚠️ کلید در فرانت |

**نبود کتابخانه‌های رایج** (برخلاف ادعای برخی ابزارهای AI):
- ❌ MUI/Material-UI (از Tailwind + کامپوننت‌های سفارشی استفاده می‌شود)
- ❌ Zustand (از Context API + workflowStore)
- ❌ TanStack Query (از fetch مستقیم)
- ❌ React Hook Form (از DynamicFormRenderer سفارشی)
- ❌ Axios (از fetch API)
- ❌ @supabase/supabase-js (از RayApiClient سفارشی)
- ❌ date-fns (از توابع شمسی سفارشی)
- ❌ Zod (از validateDynamicForm سفارشی)

---

## ۳. ممیزی امنیتی

### 🔴 مشکلات Critical (P0 — همین امروز)

#### C1 — نشت کلیدهای محرمانه
- **محل**: `.env:5`, `.env.local:8,9,14,16,19`
- **مشکل**: Google API Key واقعی (`AIzaSyBbrl8wKH28MYJn0yx2AZO6fqQUyhlm-KI`)، رمز PostgreSQL (`Rahil1367@`)، Supabase anon key، JWT secret ضعیف (`newray-dev-jwt-secret-min16chars`)
- **توضیح**: `.gitignore` صحیح است اما فایل‌ها در archive موجودند → احتمالاً در git history
- **راهکار**: revoke همه کلیدها، چرخش پسورد DB و JWT secret، `git filter-repo` برای پاکسازی history

#### C2 — IDOR در change-password
- **محل**: `scripts/local-api-server.mjs:877`
- **مشکل**: `const userId = body?.user_id` — `user_id` از body خوانده می‌شود نه از session
- **ریسک**: هر کاربر می‌تواند رمز کاربر دیگر را با brute-force تغییر دهد (با نرخ auth=۶۰/min و رمزهای پیش‌فرض شناخته‌شده، عملی)
- **راهکار**: `user_id` را از `session.userId` بخوانید، نه از body

#### C3 — blocklist exec_read_only_query ناکارآمد
- **محل**: `supabase/migrations/supabase_migration_zz_exec_read_only_hardening.sql:29,42-44`
- **مشکل**: `q_upper := upper(q)` سپس `IF q_upper ~ blocked` با pattern lowercase — اما regex `~` در PostgreSQL case-sensitive است → **هیچ‌گاه match نمی‌شود**
- **ریسک**: admin می‌تواند `SELECT password_hash FROM app_users` اجرا کند و هش‌ها را بدزدد
- **راهکار**: استفاده از `~*` (case-insensitive) یا lowercase کردن pattern

### 🟠 مشکلات High (P1)

| # | مشکل | محل | راهکار |
|---|------|-----|--------|
| H1 | JWT غیرفعال = API بدون auth | اگر `LOCAL_API_JWT_SECRET` تنظیم نشود، API کاملاً باز است | اجبار secret در startup |
| H2 | apikey در frontend bundle | `VITE_API_KEY` در مرورگر قابل استخراج است | endpoint بک‌اند برای Gemini |
| H3 | rate limit ضعیف (۶۰/min) | brute-force ممکن | ۵/min + lockout |
| H4 | رمز پیش‌فرض admin/admin + 123456 | `bootstrap-admin.mjs` | gate قوی‌تر |
| H5 | session در localStorage (XSS) | `sessionToken.ts` | HttpOnly cookie |
| H6 | CORS `*` پیش‌فرض | `local-api-server.mjs:86` | explicit origin |
| H7 | SECURITY DEFINER + dynamic SQL | `exec_read_only_query` | parameterized |
| H8 | GRANT به anon | migration‌های قدیمی | REVOKE |
| H9 | RLS `USING(true)` برای اکثر جداول | `newray_app_rls.sql` | policy per-user |

### 🟡 مشکلات Medium (P2)
- revocation in-memory (با restart از بین می‌رود)
- audit triggers ناقص (فقط ۲۸ جدول)
- password policy ضعیف (MIN=8، بدون complexity)
- نبود account lockout
- CSP فقط روی API (نه HTML)

### ✅ نقاط قوت امنیتی (تأیید شده در کد)
- ✅ Parameterized SQL در همه مسیرها
- ✅ `quoteId`/`assertSafeIdent` برای identifier
- ✅ Allowlist جداول/RPC
- ✅ Per-user scope + RLS (لایه API)
- ✅ Gate `mustChangePassword` سمت سرور
- ✅ bcrypt rounds=12
- ✅ Session revocation (logout)
- ✅ CSP strict روی API responses
- ✅ Sanitize خطاها (sqlState → پیام فارسی)
- ✅ Redact password/hash در responses
- ✅ Timing-safe JWT verify
- ✅ بدون `eval`/`dangerouslySetInnerHTML`/`new Function`
- ✅ UUID validation در write/filter

---

## ۴. ممیزی کارایی و کد

### متریک‌های کلیدی واقعی

| متریک | مقدار | وضعیت |
|-------|-------|-------|
| LOC کل | ۶۳٬۱۹۶ | بزرگ |
| فایل‌های TS/TSX | ۲۴۸ | — |
| `any` | ۱٬۰۸۰ مورد در ۹۲ فایل | 🔴 زیاد |
| `React.memo` | **۰ مورد** | 🔴 صفر! |
| TSConfig `strict` | غیرفعال | 🔴 |
| Virtualization در SmartTable | ندارد | 🔴 |
| صفحه‌بندی واقعی سرور | ندارد (`maxRows=15000`) | 🔴 |
| Memoization مقدار AppContext | ندارد | 🔴 |
| God files (>۵۰۰ خط) | ۳۶ فایل | 🟠 |
| `React.lazy` | ۶۵+ | ✅ عالی |
| `manualChunks` | ۱۱ | ✅ |
| Polling همزمان | ۳ تایمر (۱۵s + ۶۰s + ۱۲۰s) | 🟠 |

### 🔴 Quick Win‌ها (کم‌ریسک، تأثیر بالا)

#### QW-1: useMemo در AppContext (بحرانی، ۱ ساعت)
- **محل**: `contexts/AppContext.tsx:735`
- **مشکل**: مقدار `value` در Context بدون memoization است → هر تغییر state باعث re-render تمام ۸ مصرف‌کننده می‌شود
- **راهکار**: `const value = useMemo(() => ({...}), [deps])`

#### QW-2: صفحه‌بندی واقعی سرور (بحرانی، ۲-۳ روز)
- **محل**: `hooks/useServerTable.ts:77`
- **مشکل**: `maxRows=15000` — تا ۱۵۰۰۰ ردیف یک‌باره fetch می‌کند
- **راهکار**: استفاده از `.range()` + `count=exact` (سرور از قبل پشتیبانی می‌کند در `local-api-server.mjs:1028-1041`)

#### QW-3: پاک‌سازی SplashScreen stale
#### QW-4: حذف polling session timeout (۱۲۰s غیرضروری)
#### QW-5: افزایش polling یادآور از ۱۵s به ۶۰s
#### QW-6: `useDeferredValue` روی `colSearch` (الان فقط روی `globalSearch` است)
#### QW-7: حذف splash delay مصنوعی (قبلاً ۱.۸-۲.۸s، الان ۵۰۰ms — می‌تواند ۰ شود)

### 🟠 بهبودهای متوسط

- **M-1**: Virtualization با `@tanstack/react-virtual` روی `<tbody>` SmartTable
- **M-2**: Split AppContext به Auth/UIPrefs/Permissions/Session
- **M-3**: Cache AST در expression engine `reportTemplates.ts` (هر expression برای هر ردیف re-parse می‌شود)
- **M-4**: شکستن god files (`ReportTemplateDesign.tsx` ۲۲۶۸ خط، `useAdminLogic.ts` ۱۸۰۲ خط)

### ✅ نقاط قوت کارایی
- ✅ Lazy loading گسترده (۶۵+ route)
- ✅ `manualChunks` هوشمند (vendor splits)
- ✅ `safeEvalExpression` امن بدون `eval`
- ✅ Polling مبتنی بر `visibilitychange` (توقف در tab مخفی)
- ✅ Cleanup مناسب در `useEffect` (بدون memory leak)
- ✅ Query cache + UUID validation در backend
- ✅ `modulePreload: { polyfill: false }` برای کاهش درخواست اولیه
- ✅ `useDeferredValue` روی globalSearch

---

## ۵. ممیزی دیتابیس

### آمار
- ۷۳ جدول در `schema_full.sql` + ۱۹ جدول در migrations (drift)
- ۶۲ FK (۴۲ تا بدون `ON DELETE` — ریسک orphan)
- ۱۷۱ index btree، **فقط ۱ GIN** روی ۵۵ ستون jsonb
- ۱۹۴ RLS policy، اما **۰ FORCE RLS** و ۱۱ policy `Enable all access` باز

### 🔴 مشکلات بحرانی

#### DB-1: RLS تئاتر است
- **محل**: `supabase_migration_newray_app_rls.sql:17-31`
- **مشکل**: یک policy باز `USING(true) WITH CHECK(true)` روی همه جداول برای نقش `newray_app` (که API با آن وصل می‌شود) ساخته می‌شود
- **نتیجه**: RLS فعال است اما هیچ محدودیتی اعمال نمی‌کند — API لایه per-user scope را خودش اعمال می‌کند (defense-in-depth خوب اما RLS واقعی نیست)
- **راهکار**: حذف `newray_app_all` policy و جایگزینی با policy per-user واقعی + `FORCE ROW LEVEL SECURITY`

#### DB-2: drift شدید بین schema_full و migrations
- **مشکل**: FORCE RLS، mv_dashboard_stats، ext_text columns، permission_definitions، tracking_code_sequences همگی در migrations هستند ولی در `schema_full.sql` نیستند
- **نتیجه**: `schema_full.sql` مرجع نامعتبر است — backup از این فایل ناقص است
- **راهکار**: regenerate `schema_full.sql` با `pg_dump --schema-only`

#### DB-3: دو ستون موازی password
- **مشکل**: `password` (plain text) + `password_hash` (bcrypt) — fallback به مقایسه plain text در `verifyPassword`
- **راهکار**: DROP `password` column پس از تأیید مهاجرت کامل

#### DB-4: migration runner بدون tracking
- **مشکل**: ۲۹ migration غیر idempotent، دو migration با هم در تضاد (`db_integrity_comprehensive` و `zz_fix_schema_incompatibilities`)
- **راهکار**: ساخت جدول `schema_migrations` + idempotent کردن

#### DB-5: ۱۸ ستون تاریخ به‌صورت text
- **مشکل**: ستون‌های تاریخ (مثل `created_at` در messages) به‌صورت `text` به‌جای `date`/`timestamptz`
- **راهکار**: migrate به `date`/`timestamptz`

#### DB-6: فقدان GIN روی jsonb‌های پرکاربرد
- **مشکل**: `data_change_audit.new_data`, `work_orders.labor_details` بدون GIN index
- **راهکار**: `CREATE INDEX ... USING GIN (column)`

### ✅ نقاط قوت دیتابیس
- ✅ نقش `newray_app` به‌درستی `NOSUPERUSER NOBYPASSRLS`
- ✅ `db-session.mjs` مکانیزم `set_config('app.user_id', ...)` صحیح دارد
- ✅ ۲۲ تابع SECURITY DEFINER همگی `SET search_path = public` دارند
- ✅ `tracking_code_sequences` با atomic `INSERT ... ON CONFLICT` (race condition ندارد)
- ✅ Audit table با ۳ index معنادار
- ✅ `fk_and_filter_indexes.sql` شامل ۴۰+ index هوشمند با filter
- ✅ backup با retention ۱۴ روزه

---

## ۶. ممیزی CMMS (نگهداری و تعمیرات)

### پوشش ماژول‌های استاندارد CMMS

| ماژول | وضعیت | توضیح |
|-------|-------|-------|
| 🟢 Work Order Management | کامل | `work_orders`, `service_repair` — lifecycle کامل |
| 🟢 Inventory Management | کامل | `parts`, `part_requests`, `inventory` |
| 🟢 Personnel Management | کامل | `personnel`, `training`, `performance` |
| 🟢 Document Control | کامل | `technical_documents` |
| 🟠 Asset Management | ناقص | `equipment` دارد اما فیلدهای بحرانی گمشده (warranty, criticality) |
| 🟠 Preventive Maintenance | ناقص | PM Scheduler فقط شبیه‌سازی! (`alert('شبیه‌سازی')`) |
| 🟠 Purchasing | ناقص | `purchase_requests` اما بدون PO/GRN/Vendor |
| 🟠 HSE | ناقص | `work_permits`, `hse_reports` اما PermitToWork.delete فقط alert |
| 🟡 Inspections | ناقص | دو سیستم موازی (legacy + dynamic) |
| 🔴 KPIs | بحرانی | MTBF/MTTR **Mock** است (`KPIs.tsx:67` کامنت صریح) |

### قابلیت‌های عملیاتی (۱۷ قابلیت)

| قابلیت | وضعیت |
|--------|-------|
| 🟢 Work Order Lifecycle | موجود |
| 🟢 Downtime Tracking | موجود |
| 🟢 BOM (Bill of Materials) | موجود |
| 🟡 Priority & Scheduling | ناقص |
| 🟡 Resource Allocation | ناقص |
| 🟡 Asset Hierarchy | ناقص |
| 🟡 QR/Barcode | ناقص (فقط در inspection) |
| 🔴 Cost Tracking | غایب (`total_cost` همیشه 0) |
| 🔴 MTTR/MTBF واقعی | غایب (Mock) |
| 🔴 Mobile Field Service | غایب |
| 🔴 Notifications & Alerts | غایب |
| 🔴 Calibration Management | غایب |
| 🔴 Warranty Tracking | غایب |
| 🔴 Spare Parts Forecasting | غایب |
| 🔴 Energy Management | غایب |
| 🔴 Condition Monitoring (IoT) | غایب |
| 🔴 Predictive Maintenance | غایب |

**نرخ غیاب قابلیت‌ها: ۵۹٪**

### 🔴 باگ‌های بحرانی CMMS

1. **PM Scheduler فقط شبیه‌سازی**: `PMScheduler.handleIssueWorkOrder` و دکمه ویرایش فقط `alert('شبیه‌سازی')` می‌دهند — PM واقعاً اجرا نمی‌شود
2. **PermitToWork.delete فقط alert**: `handleDelete` واقعاً حذف نمی‌کند
3. **KPI‌ها Mock**: `KPIs.tsx:67` کامنت صریح «Mock Trend Data» دارد — MTBF/MTTR simplified است
4. **Cost Tracking غایب**: `work_orders.total_cost` همیشه 0 می‌ماند — هیچ محاسبه خودکار هزینه‌ای وجود ندارد
5. **Inspections دو سیستم موازی**: جداول `inspections` و `checklist_results` در `schema_full.sql` نیستند — backup ناقص

### ✅ نقاط قوت CMMS
- ✅ پوشش ۴ ماژول کامل (WO, Inventory, Personnel, Documents)
- ✅ فرم/گزارش کاملاً داینامیک (وجه تمایز)
- ✅ گردش کار قابل طراحی (WorkflowDesigner)
- ✅ کارتابل و پیام‌رسانی داخلی
- ✅ ردیابی تغییرات (DataChangeTracking)
- ✅ پشتیبانی RTL و شمسی
- ✅ گزارش‌های چاپی پویا

---

## ۷. پتانسیل‌های توسعه و قابلیت‌های جدید

### 🎯 اولویت‌بندی بر اساس ارزش کسب‌وکار

#### فاز ۱ (۳ ماه) — اصلاح و تکمیل پایه
| قابلیت | ارزش | اولویت |
|--------|------|--------|
| اصلاح باگ‌های شبیه‌سازی (PM, PermitToWork) | بحرانی | P0 |
| فیلدهای بحرانی equipment (warranty, criticality, serial) | بالا | P0 |
| Cost Calculation خودکار (قطعه + دستمزد) | بالا | P0 |
| نرمالایز labor/parts در work_orders | بالا | P0 |
| اتوماسیون PM (تولید خودکار WO بر اساس فرکانس) | بالا | P0 |
| KPI واقعی (MTTR/MTBF/Availability) | بالا | P0 |
| Notifications & Alerts (داخل اپ + ایمیل) | بالا | P1 |
| تست E2E (Cypress/Playwright) | متوسط | P1 |

#### فاز ۲ (۶ ماه) — گسترش عملیاتی
| قابلیت | ارزش | اولویت |
|--------|------|--------|
| Calibration Management | بالا | P1 |
| Warranty Tracking | بالا | P1 |
| Stock Movements (IN/OUT/TRANSFER) | بالا | P1 |
| Spare Parts Forecasting | متوسط | P1 |
| Vendor/PO/GRN (خرید کامل) | بالا | P1 |
| Offline واقعی (PWA با IndexedDB) | بالا | P1 |
| QR/Barcode در همه فرم‌ها | متوسط | P2 |
| Gantt Chart برای پروژه‌ها | متوسط | P2 |
| Mobile App (PWA installable) | متوسط | P2 |

#### فاز ۳ (۱۲ ماه) — تحول دیجیتال
| قابلیت | ارزش | اولویت |
|--------|------|--------|
| IoT Integration (TimescaleDB + MQTT) | بسیار بالا | P2 |
| Predictive Maintenance (ML) | بسیار بالا | P2 |
| Energy Management | متوسط | P2 |
| RCM (Reliability-Centered Maintenance) | متوسط | P2 |
| ERP Integration (SAP/Oracle) | بالا | P2 |
| SCADA Integration | متوسط | P3 |
| AI Assistant پیشرفته (Gemini با context DB) | متوسط | P3 |

### 💡 قابلیت‌های نوآورانه پیشنهادی

1. **Mobile Field Service**: اپ موبایل برای تکنسین‌ها با offline sync، GPS، و عکس
2. **Digital Twin**: مدل دیجیتال تجهیزات با تاریخچه کامل
3. **Augmented Reality (AR)**: راهنمای تعمیر با AR برای تکنسین‌ها
4. **Voice-to-Text**: ثبت گزارش تکنسین با صدا
5. **Smart Scheduling**: هوش مصنوعی برای زمان‌بندی WO بر اساس مهارت، در دسترس بودن، اولویت
6. **Spare Parts Barcode**: اسکن قطعه برای IN/OUT انبار
7. **Equipment QR**: اسکن QR تجهیز برای دیدن تاریخچه کامل
8. **Automated Reports**: گزارش هفتگی/ماهانه خودکار به ایمیل مدیران

---

## ۸. نقاط قوت کلی پروژه

1. ✅ **معماری Feature-based** تمیز و قابل نگهداری
2. ✅ **مستندات بسیار کامل** (۲۲ فایل در `docs/`)
3. ✅ **فرم/گزارش کاملاً داینامیک** (وجه تمایز — No-Code)
4. ✅ **بک‌اند محلی مستقل** (بدون وابستگی ابری)
5. ✅ **PWA با offline shell**
6. ✅ **پشتیبانی RTL و شمسی** کامل
7. ✅ **۸ تم رنگی** قابل تنظیم
8. ✅ **Cursor Rules** (۱۳ rule برای توسعه بهینه)
9. ✅ **RLS + per-user scope** (defense-in-depth)
10. ✅ **Audit trail** (ردیابی تغییرات)
11. ✅ **Expression engine امن** (بدون eval)
12. ✅ **Lazy loading** سراسری
13. ✅ **GitHub Actions CI** موجود

---

## ۹. نقاط ضعف بحرانی (خلاصه)

| # | مشکل | شدت | حوزه |
|---|------|-----|------|
| 1 | نشت کلیدها در .env | 🔴 Critical | امنیت |
| 2 | IDOR در change-password | 🔴 Critical | امنیت |
| 3 | blocklist exec_read_only ناکارآمد | 🔴 Critical | امنیت |
| 4 | RLS تئاتر (USING(true)) | 🔴 Critical | دیتابیس |
| 5 | drift شدید schema_full | 🔴 Critical | دیتابیس |
| 6 | PM Scheduler فقط شبیه‌سازی | 🔴 Critical | CMMS |
| 7 | KPI‌ها Mock | 🔴 Critical | CMMS |
| 8 | AppContext بدون memoization | 🟠 High | کارایی |
| 9 | useServerTable pagination واقعی نیست | 🟠 High | کارایی |
| 10 | ۱۰۸۰ `any` + ۰ `React.memo` | 🟠 High | کد |

---

## ۱۰. نقشه راه پیشنهادی

### هفته ۱-۲: اصلاحات فوری (P0)
- [ ] رفع C1 (revoke کلیدها، چرخش پسورد)
- [ ] رفع C2 (user_id از session)
- [ ] رفع C3 (case-insensitive regex)
- [ ] رفع DB-1 (FORCE RLS + policy per-user)
- [ ] رفع DB-2 (regenerate schema_full)
- [ ] رفع باگ‌های شبیه‌سازی PM/PermitToWork
- [ ] پیاده‌سازی KPI واقعی
- [ ] Cost calculation خودکار

### ماه ۱: Quick Wins کارایی + امنیت
- [ ] QW-1: useMemo در AppContext
- [ ] QW-2: pagination واقعی سرور
- [ ] H1-H9: رفع مشکلات High امنیتی
- [ ] DB-3: DROP password column
- [ ] DB-6: GIN index روی jsonb

### ماه ۲-۳: تکمیل CMMS
- [ ] Notifications & Alerts
- [ ] فیلدهای بحرانی equipment
- [ ] اتوماسیون PM
- [ ] تست E2E
- [ ] Split AppContext

### ماه ۴-۶: گسترش عملیاتی
- [ ] Calibration Management
- [ ] Warranty Tracking
- [ ] Vendor/PO/GRN
- [ ] Offline واقعی (IndexedDB)
- [ ] Virtualization SmartTable

### ماه ۷-۱۲: تحول دیجیتال
- [ ] IoT Integration
- [ ] Predictive Maintenance
- [ ] Mobile App
- [ ] AI Assistant پیشرفته

---

## ۱۱. پاسخ به سوالات رایج

| سوال | پاسخ |
|------|------|
| آیا RLS پیکربندی شده؟ | ⚠️ فعال اما `USING(true)` — عملاً تئاتر است |
| آیا از PgBouncer استفاده می‌شود؟ | ✅ مستند در `docs/pgbouncer.example.ini` |
| آیا Sentry هست؟ | ❌ هنوز نه |
| برنامه استقرار؟ | LAN (nginx + PM2)، Liara، یا GitHub Pages |
| آیا backup هست؟ | ✅ `scripts/backup-db.ps1` + retention ۱۴ روز |
| آیا تست E2E هست؟ | ❌ فقط ۲ فایل تست واحد |
| حجم bundle؟ | ~۴MB (vendor-xlsx ۱.۳MB روی critical path) |

---

## ۱۲. نتیجه‌گیری

NewRay-GLM_5.2 **پتانسیل بالایی** دارد. پایه معماری قوی است، مستندات عالی، و فرم داینامیک وجه تمایز واقعی است. اما **چند ضعف بحرانی** وجود دارد که باید پیش از production رفع شوند:

1. **امنیت**: ۳ آسیب‌پذیری Critical (نشت کلید، IDOR، blocklist ناکارآمد)
2. **دیتابیس**: RLS تئاتر + drift شدید
3. **CMMS**: PM و KPI فقط شبیه‌سازی/Mock

با رفع این ۷ مورد (تخمین ۱-۲ هفته کار متمرکز)، پروژه آماده استقرار pilot است. سپس می‌توان به فازهای گسترش عملیاتی و تحول دیجیتال پرداخت.

**توصیه نهایی**: این پروژه ارزش سرمایه‌گذاری دارد. با یک تیم ۲ نفره (۱ توسعه‌دهنده + ۱ کارشناس CMMS) و Cursor، می‌توان در ۳ ماه به یک محصول production-ready رسید.

---

## مراجع

- **worklog کامل**: `docs/archive/worklog-full.md`
- **چالش‌ها**: `docs/CHALLENGES_AND_KNOWN_ISSUES.md`
- **تاریخچه توسعه**: `docs/DEVELOPMENT_HISTORY.md`
- **راهنمای دیتابیس**: `docs/DATABASE_LOCAL_SETUP.md`
- **اصلاحات**: `docs/DEPLOY_FIXES.md`
