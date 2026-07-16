# مانیفست معماری NewRay — Enterprise Platform

> این سند مرجع نهایی همه تصمیمات معماری است.
> هر تغییر در پروژه باید با این مانیفست سازگار باشد.
> اگر تغییری با این مانیفست در تضاد است، ابتدا مانیفست را به‌روزرسانی کنید، سپس تغییر را اعمال کنید.

---

## ۱. چشم‌انداز

NewRay یک نرم‌افزار CMMS/EAM صنعتی نیست — یک **پلتفرم Enterprise** است که:
- با کمترین تغییر، نیازهای کارخانه‌های مختلف را پوشش دهد
- طی ۵-۱۰ سال آینده بدون بازنویسی اساسی قابل توسعه باشد
- از ده‌ها هزار تجهیز، میلیون‌ها رکورد، صدها کاربر همزمان پشتیبانی کند

---

## ۲. اصول توسعه

### اصل ۱: معماری بر سرعت توسعه ترجیح داده می‌شود
- اگر یک راه‌حل سریع باعث بدهی فنی می‌شود، رد کنید
- اگر یک refactor بنیادی لازم است، ابتدا پیشنهاد دهید، سپس اجرا کنید

### اصل ۲: هیچ قابلیت جدیدی نباید Coupling را افزایش دهد
- ماژول‌ها باید مستقل باشند
- ارتباط ماژول‌ها از طریق interface‌های مشخص، نه ارجاع مستقیم

### اصل ۳: هر قابلیت باید قابل تست، توسعه‌پذیر و قابل نگهداری باشد
- بدون تست = بدون_deploy
- بدون مستندات = بدون نگهداری

### اصل ۴: هیچ کد تکراری تولید نشود
- DRY (Don't Repeat Yourself)
- اگر الگوی مشابهی ۳ بار تکرار شد، به کامپوننت/hook مشترک استخراج شود

### اصل ۵: Metadata-Driven اولویت اول است
- فرم‌ها، گزارش‌ها، گردش کارها، قوانین — همه از Metadata تولید می‌شوند
- هیچ فرم ثابت (hardcoded) ساخته نشود مگر در موارد خاص

### اصل ۶: هر تغییر باید با ۱۰ مورد زیر ارزیابی شود
1. مسئله چیست؟
2. چرا این راهکار؟
3. مزایا
4. معایب
5. تأثیر بر سایر ماژول‌ها
6. ریسک تغییر
7. نیاز به Migration
8. نیاز به Refactor
9. تأثیر بر Performance
10. تأثیر بر امنیت

---

## ۳. موتورهای اصلی پلتفرم

### ۳.۱. Dynamic Form Engine
```
┌─────────────────────────────────────────────────┐
│              Form Metadata (JSON)                │
│  ┌──────┐  ┌──────┐  ┌──────┐  ┌──────┐       │
│  │ Tabs │  │Sections│ │Fields│  │Rules │       │
│  └──┬───┘  └──┬───┘  └──┬───┘  └──┬───┘       │
│     │         │         │         │             │
│     └─────────┴─────────┴─────────┘             │
│                    │                             │
│              ┌─────▼─────┐                       │
│              │  Renderer  │ ← DynamicFormRenderer│
│              └─────┬─────┘                       │
│                    │                             │
│              ┌─────▼─────┐                       │
│              │  Validator │ ← validateDynamicForm│
│              └─────┬─────┘                       │
│                    │                             │
│              ┌─────▼─────┐                       │
│              │  Saver     │ ← save with snapshot │
│              └───────────┘                       │
└─────────────────────────────────────────────────┘
```

**الزامات:**
- ✅ هر فرم دارای Version است
- ✅ تغییر فرم داده‌های قدیمی را خراب نمی‌کند (Schema Snapshotting)
- ✅ رکوردهای قدیمی با نسخه فرم زمان ثبت خود نمایش داده می‌شوند
- ✅ تب‌های متعدد، گروه‌بندی، ترتیب دلخواه
- ✅ فیلدهای شرطی (show/hide)
- ✅ فیلدهای محاسباتی (computed)
- ✅ قوانین اعتبارسنجی (validation rules)
- ✅ نمایش/مخفی بر اساس نقش کاربر (per-field permissions)
- ✅ قابلیت توسعه بدون تغییر کد اصلی

### ۳.۲. Workflow Engine
```
┌─────────────────────────────────────────────────┐
│           Workflow Definition (JSON)             │
│  ┌──────┐  ┌──────┐  ┌──────┐  ┌──────┐       │
│  │Steps │  │Assignee│ │Conds │  │Rules │       │
│  └──┬───┘  └──┬───┘  └──┬───┘  └──┬───┘       │
│     └─────────┴─────────┴─────────┘             │
│                    │                             │
│              ┌─────▼─────┐                       │
│              │  Engine    │ ← workflowEngine.ts  │
│              └─────┬─────┘                       │
│                    │                             │
│              ┌─────▼─────┐                       │
│              │ Cartable   │ ← cartable_items     │
│              └─────┬─────┘                       │
│                    │                             │
│              ┌─────▼─────┐                       │
│              │  History   │ ← workflow_history   │
│              └───────────┘                       │
└─────────────────────────────────────────────────┘
```

**الزامات:**
- ✅ تمام مراحل فرآیند توسط مدیر سیستم تعریف می‌شود (نه کد)
- ✅ هر Workflow دارای Version است
- ✅ مرحله، مسئول، شرط انتقال، قوانین، اعلان‌ها، تاریخچه کامل
- ✅ قابلیت نسخه‌بندی
- ✅ موازی‌سازی مراحل (parallel branching) در آینده

### ۳.۳. Report Engine
```
┌─────────────────────────────────────────────────┐
│           Report Definition (JSON)               │
│  ┌──────┐  ┌──────┐  ┌──────┐  ┌──────┐       │
│  │Fields│  │Layout│  │Query │  │Chart │       │
│  └──┬───┘  └──┬───┘  └──┬───┘  └──┬───┘       │
│     └─────────┴─────────┴─────────┘             │
│                    │                             │
│              ┌─────▼─────┐                       │
│              │  Runtime   │ ← DynamicReportRuntime│
│              └─────┬─────┘                       │
│                    │                             │
│              ┌─────▼─────┐                       │
│              │  Template  │ ← ReportTemplateDesign│
│              └─────┬─────┘                       │
│                    │                             │
│              ┌─────▼─────┐                       │
│              │  Export    │ ← PDF / Excel         │
│              └───────────┘                       │
└─────────────────────────────────────────────────┘
```

**الزامات:**
- ✅ گزارش‌ها از Metadata و ساختار فرم‌ها تولید می‌شوند
- ✅ وابسته به فرم‌های ثابت نیستند
- ✅ در آینده اتصال به Stimulsoft، Power BI و سایر ابزارها
- ✅ خروجی PDF با کیفیت چاپی

### ۳.۴. Rule Engine (آینده)
```
┌─────────────────────────────────────────────────┐
│              Rule Definition (JSON)              │
│  ┌──────┐  ┌──────┐  ┌──────┐  ┌──────┐       │
│  │Trigger│ │Condition│ │Action│ │Target│       │
│  └──┬───┘  └──┬───┘  └──┬───┘  └──┬───┘       │
│     └─────────┴─────────┴─────────┘             │
│                    │                             │
│              ┌─────▼─────┐                       │
│              │  Evaluator │ ← (آینده)            │
│              └───────────┘                       │
└─────────────────────────────────────────────────┘
```

**نمونه قوانین:**
- اگر اولویت بحرانی بود → اعلان به مدیر
- اگر توقف بیش از ۴ ساعت شد → ارتقا به مدیر
- اگر PM انجام نشد → هشدار
- اگر موجودی انبار کمتر از حد مجاز شد → درخواست خرید

**الزامات:**
- قوانین داخل کد نوشته نمی‌شوند
- توسط مدیر سیستم تعریف می‌شوند
- مستقل از Workflow هستند

### ۳.۵. Notification Engine (آینده)
```
┌─────────────────────────────────────────────────┐
│           Notification Definition                │
│  ┌──────┐  ┌──────┐  ┌──────┐  ┌──────┐       │
│  │Event │  │Channel│ │Template│ │Recipient│     │
│  └──┬───┘  └──┬───┘  └──┬───┘  └──┬───┘       │
│     └─────────┴─────────┴─────────┘             │
│                    │                             │
│              ┌─────▼─────┐                       │
│              │  Dispatcher│ ← (آینده)            │
│              └─────┬─────┘                       │
│                    │                             │
│         ┌──────────┼──────────┐                 │
│         │          │          │                  │
│    ┌────▼───┐ ┌───▼────┐ ┌───▼────┐            │
│    │In-App  │ │ Email  │ │SMS/Tele│            │
│    └────────┘ └────────┘ └────────┘            │
└─────────────────────────────────────────────────┘
```

**کانال‌ها:**
- پیام داخلی (موجود)
- ایمیل (آینده)
- پیامک (آینده)
- تلگرام (آینده)
- API webhook (آینده)

---

## ۴. معماری دیتابیس

### ۴.۱. اصول
- **Normalization**: تا ۳NF، در موارد خاص denormalization با justifications
- **Index Strategy**: btree برای FK و filter، GIN برای jsonb، partial index برای filter‌های پراستفاده
- **Foreign Keys**: همه ارتباطات با FK، ON DELETE مشخص
- **Partitioning**: برای جداول بزرگ (audit, logs) در آینده
- **Audit Log**: trigger روی همه جداول حساس
- **Soft Delete**: در موارد لازم (مثلاً equipment، work_orders)
- **Migration**: idempotent، با tracking table

### ۴.۲. Versioning استاندارد
هر جدول متادیتا (form definitions, workflow definitions, report definitions) باید:
1. **Draft/Publish separation** داشته باشد
2. **Append-only versioning** داشته باشد (نه overwrite)
3. **Snapshot** در زمان ثبت رکورد ذخیره کند
4. **Published version** مشخص باشد

```
report_definitions (1) ───< report_definition_versions (N)
    │                              │
    │                              │ form_schema (JSON)
    │                              │ version (int)
    │                              │ is_published (bool)
    │                              │ created_at
    │
    └──< report_records (N)
              │
              │ payload (JSON)
              │ schema_snapshot (JSON) ← کپی schema در زمان ثبت
              │ definition_version (int) ← FK to versions
```

---

## ۵. معماری فرانت‌اند

### ۵.۱. لایه‌بندی
```
features/           ← ماژول‌های مستقل (feature-based)
├── inspection/
│   ├── components/
│   ├── hooks/
│   ├── services/
│   ├── types.ts
│   └── index.ts
└── reports/
    ├── engine/
    └── presets/

components/         ← کامپوننت‌های مشترک
├── ui/             ← primitives (Modal, Toast, Button, Input)
├── formDesign/
├── reportTemplate/
└── workflow/

services/           ← لایه سرویس (API calls)
contexts/           ← React Context (split شده)
hooks/              ← hooks مشترک
utils/              ← توابع خالص
lib/                ← کتابخانه‌های داخلی (rayApi, etc.)
```

### ۵.۲. الگوهای اجباری
- **Container/Presentational**: logic در Container، UI در Presentational
- **Custom Hooks**: منطق تجاری در hooks، نه در کامپوننت
- **React.memo**: روی کامپوننت‌های سنگین
- **useCallback/useMemo**: روی توابع/مقادیر پاس‌داده‌شده
- **Repository Pattern**: سرویس‌ها از طریق interface با API صحبت می‌کنند

---

## ۶. معماری بک‌اند

### ۶.۱. ساختار
```
scripts/server/
├── index.mjs              ← HTTP server + routing
├── handlers/              ← request handlers
├── middleware/            ← auth, cors, error, access-control
├── utils/                 ← http, validators, query-builder
└── lib/                   ← db-session, password-auth, etc.
```

### ۶.۲. اصول
- **Single Responsibility**: هر فایل یک مسئولیت
- **Parameterized SQL**: همیشه $1, $2
- **Allowlist**: جداول و RPC‌های مجاز
- **RLS**: defense-in-depth با API scope
- **Rate Limiting**: برای auth و data
- **Error Handling**: پیام فارسی، نه نشت schema

---

## ۷. امنیت

### ۷.۱. لایه‌ها
1. **Authentication**: JWT با session revoke
2. **Authorization**: RBAC + per-field permissions (آینده)
3. **Data Validation**: سمت کلاینت + سرور
4. **SQL Injection**: parameterized + allowlist
5. **XSS**: بدون dangerouslySetInnerHTML، CSP
6. **CSRF**: API key + session
7. **RLS**: per-user policies + FORCE
8. **Audit**: trigger روی همه جداول حساس

### ۷.۲. Password Policy
- حداقل ۱۰ کاراکتر (پیش‌نهاد)
- Complexity (uppercase, lowercase, digit, special)
- History (جدول password_history)
- Lockout (بعد از ۵ تلاش ناموفق)
- No default passwords (enforcement سمت سرور)

---

## ۸. عملکرد (Performance)

### ۸.۱. اهداف
- ۵۰٬۰۰۰+ تجهیز
- میلیون‌ها رکورد
- صدها کاربر همزمان
- داشبوردهای نزدیک به بلادرنگ
- جستجوی سریع (< 200ms)
- گزارش‌گیری با حجم بالا

### ۸.۲. استراتژی
- **Index**: btree + GIN + partial
- **Pagination**: سمت سرور (limit/offset/count)
- **Virtualization**: react-window برای لیست‌های بزرگ
- **Cache**: query cache در API + React Query (آینده)
- **Materialized Views**: برای dashboard
- **Lazy Loading**: همه صفحات
- **Code Splitting**: manualChunks هوشمند
- **Debounce**: روی search و input‌های پراستفاده

---

## ۹. نگاه CMMS

هر Feature باید **ارزش عملیاتی** ایجاد کند:

| قابلیت | ارزش عملیاتی |
|--------|-------------|
| Cost Tracking | مدیر می‌تواند هزینه نگهداری را ببیند |
| KPI واقعی | مدیر می‌تواند تصمیم بگیرد |
| PM Automation | بازرسی‌های دوره‌ای اجرا می‌شوند |
| Notifications | کاربر از کارتابل خبردار می‌شود |
| Asset Criticality | اولویت‌بندی تجهیزات |
| Warranty Tracking | ضمانت تجهیزات پیگیری می‌شود |
| Calibration | کالیبراسیون ابزار دقیق |
| IoT Integration | پایش وضعیت لحظه‌ای |
| Predictive | پیش‌بینی خرابی |

**اگر قابلیتی فقط باعث پیچیده‌تر شدن نرم‌افزار شود و ارزش واقعی نداشته باشد، پیشنهاد نشود.**

---

## ۱۰. فرآیند توسعه

### ۱۰.۱. قبل از هر تغییر
1. مسئله را مشخص کن
2. راهکار را با ۱۰ معیار ارزیابی کن
3. اگر Refactor بنیادی لازم است، پیشنهاد بده
4. پس از تأیید، اجرا کن

### ۱۰.۲. قبل از commit
- [ ] هیچ `any` جدید اضافه نشده
- [ ] هیچ `alert()` اضافه نشده
- [ ] کامپوننت جدید > ۳۰۰ خط ندارد
- [ ] logic تکراری استخراج شده
- [ ] React.memo روی کامپوننت‌های سنگین
- [ ] error handling فارسی
- [ ] type safety رعایت شده

### ۱۰.۳. قبل از deploy
- [ ] `npm run lint` بدون خطا
- [ ] `npm run typecheck` بدون خطا
- [ ] `npm run build` بدون خطا
- [ ] migration‌ها idempotent
- [ ] مستندات به‌روزرسانی شده

---

## ۱۱. اصل نهایی

> هدف، ساخت یک CMMS معمولی نیست.
> هدف، ایجاد یک **پلتفرم Enterprise** است که طی سال‌های آینده بدون بازنویسی اساسی، قابل توسعه، قابل نگهداری و قابل سفارشی‌سازی برای صنایع مختلف باشد.
>
> **بزرگ‌ترین ریسک، باگ نیست — از دست رفتن انسجام معماری است.**
>
> هر تغییر باید با معماری کل سیستم سازگار باشد.

---

## ۱۲. مراجع

- `docs/PHASE0_AUDIT.md` — ممیزی کامل سیستم
- `docs/ERD.md` — نمودار ارتباط موجودیت‌ها
- `docs/AUDIT_REPORT.md` — گزارش ممیزی تخصصی
- `docs/CHALLENGES_AND_KNOWN_ISSUES.md` — چالش‌ها
- `.cursor/rules/architecture-patterns.mdc` — الگوهای معماری برای Cursor
- `.cursor/rules/dynamic-engine-challenges.mdc` — چالش‌های موتور داینامیک
