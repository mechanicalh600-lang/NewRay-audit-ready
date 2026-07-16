# 📜 NewRay Constitution

> **قانون اساسی پروژه رای‌نو**
>
> این سند بالاترین مرجع معماری پروژه است. هر تصمیم، هر ADR، هر خط کد باید با این اصول هماهنگ باشد. هر نقض این اصول، نیازمند اصلاحیه اساسی (Amendment) با تأیید Architecture Review است.
>
> الهام از پیشنهاد CTO: «یک قانون اساسی پروژه. نه مانیفست. نه ADR.»

---

## مقدمه

رای‌نو (NewRay) یک سیستم CMMS/EAM صنعتی است که در حال تبدیل شدن از یک نرم‌افزار CRUD به یک **سکوی توسعه برای نرم‌افزارهای صنعتی** است. این سند، اصول غیرقابل مذاکره معماری را تعریف می‌کند.

این اصول **قوانین** هستند، نه راهنما. نقض آن‌ها = باگ معماری، نه سبک شخصی.

---

## اصل ۱ — هیچ قابلیت جدیدی بدون ADR پذیرفته نمی‌شود

> **هر قابلیت معماری جدید، باید یک ADR داشته باشد.**

### تعریف «قابلیت معماری»:
- افزودن موتور جدید (مثلاً Rule Engine، Notification Service)
- تغییر الگوی موجود (مثلاً از Service به Aggregate)
- افزودن لایه جدید (مثلاً Read Model، CQRS)
- تغییر استراتژی (مثلاً single-tenant به multi-tenant)

### استثنا:
- Bug fix
- Refactor داخلی (بدون تغییر interface)
- افزودن field به entity موجود

### مکانیزم:
1. قبل از پیاده‌سازی، ADR پیشنهاد شود (`Status: Proposed`)
2. Architecture Review (در حال حاضر: CTO + Lead Developer)
3. اگر پذیرفته شد: `Status: Accepted`
4. اگر نقض ADR قبلی: ADR قبلی `Status: Superseded by ADR-XXX`

### نتیجه نقض:
کدی بدون ADR، در Architecture Test شناسایی و **reject** می‌شود.

---

## اصل ۲ — هیچ Aggregate مستقیماً Aggregate دیگر را تغییر نمی‌دهد

> **Aggregate‌ها فقط از طریق Domain Event با هم ارتباط دارند.**

### الگوی درست:
```
WorkOrder.complete()
  → raise WorkOrderCompleted event
    → AssetConsumer listens
      → asset.markMaintenanceDone()  // در transaction جدا
```

### الگوی غلط:
```
WorkOrder.complete(assetId) {
  // ❌ WorkOrder نباید Asset را مستقیم تغییر دهد
  assetRepository.findById(assetId).markMaintenanceDone()
}
```

### چرا؟
1. **Transaction Boundary:** هر aggregate در transaction خودش.
2. **Coupling:** aggregate‌ها نباید به هم وابسته باشند.
3. **Testability:** یک aggregate بدون دیگری قابل تست باشد.
4. **Scalability:** در آینده می‌توانند در سرویس‌های جدا باشند.

### استثنا (نادر):
اگر دو aggregate واقعاً در یک transaction باید باشند (مثلاً انتقال موجودی بین دو انبار)، از **Unit of Work** استفاده شود. اما این باید در ADR توجیه شود.

### مکانیزم:
- Architecture Test: هیچ فایل در `domain/work-order/` نباید `AssetAggregate` را import کند (و برعکس).
- در عوض، event‌ها در `domain/*/events/` تعریف می‌شوند و consumer‌ها در `services/` یا `infra/` به آن‌ها گوش می‌دهند.

---

## اصل ۳ — هیچ Business Rule داخل Component نوشته نمی‌شود

> **کامپوننت‌های UI فقط نمایش و interaction دارند. منطق تجاری ممنوع.**

### الگوی درست:
```tsx
// pages/maintenance/WorkOrderList.tsx
const WorkOrderList = () => {
  const { data: workOrders } = useWorkOrders();
  const handleComplete = (id: string) => {
    const result = executeWorkOrderTransition({...});
    if (!result.ok) toast.error(result.error.message);
  };
  return <SmartTable data={workOrders} onComplete={handleComplete} />;
};
```

### الگوی غلط:
```tsx
// ❌ قانون تجاری در component
const WorkOrderList = () => {
  const handleComplete = (id: string) => {
    if (workOrder.status === 'CLOSED') return; // ❌ قانون در UI
    if (workOrder.laborHours === 0) return; // ❌ قانون در UI
    // ...
  };
};
```

### چرا؟
1. **تکرار:** همان قانون در ۵ کامپوننت دیگر هم needed.
2. **تست سخت:** UI تست کردن سخت‌تر از Domain.
3. **فرسایش:** با تغییر UI، قانون گم می‌شود.

### مکانیزم:
- Architecture Test: هیچ فایل در `pages/` نباید شامل `if.*status.*===` یا `if.*laborHours.*>` باشد (heuristic).
- قوانین در Aggregate یا Domain Service.

---

## اصل ۴ — همه Business Ruleها باید در Domain باشند

> **منطق تجاری مال Domain است، نه Service، نه UI، نه Infrastructure.**

### تعریف Business Rule:
- قوانین وضعیت (status transition)
- قوانین اعتبارسنجی (validation)
- قوانین محاسبه (cost، KPI)
- قوانین دسترسی (permission مبتنی بر data)
- قوانین temporal (مثلاً «PM هر ۳۰ روز یک‌بار»)

### مکان درست:
| نوع قانون | مکان |
|---|---|
| Status transition | Aggregate + State Machine |
| Validation | Aggregate (در Factory Method) |
| Cost calculation | Aggregate (getter محاسباتی) یا Domain Service |
| Permission | Service (با reference به Aggregate) |
| Temporal | Domain Service + Scheduler |

### مکان غلط:
- `pages/*.tsx`
- `components/*.tsx`
- `services/*.ts` (اگر logic است، نه orchestration)
- `lib/rayApi/*.ts`

### مکانیزم:
- Code Review checklist: «آیا این منطق در Domain است؟»
- Architecture Test: `pages/` نباید مستقیم `domain/shared/Result` را برای logic استفاده کند.

---

## اصل ۵ — Metadata منبع حقیقت سیستم است

> **همه پیکربندی‌های پویا (Form/Workflow/Rule/Report) در Metadata Kernel ثبت می‌شوند، نه hardcoded.**

### الگوی درست:
```typescript
// Form definition در DB → توسط Kernel resolve می‌شود
const formDef = metadataKernel.resolve('work_order_form');
```

### الگوی غلط:
```typescript
// ❌ Form hardcoded در کد
const FORM_FIELDS = [
  { name: 'title', type: 'text' },
  // ...
];
```

### چرا؟
1. **تغییر بدون deploy:** مدیر می‌تواند فرم را بدون developer تغییر دهد.
2. **Versioning:** نسخه‌بندی و rollback.
3. **Compatibility:** بررسی سازگاری قبل از publish.
4. **Discovery:** موتورها می‌توانند metadata یکدیگر را پیدا کنند.

### استثنا:
- `BUILTIN_PROCESS_MODULES` و `BUILTIN_REPORT_MODULES` — seed اولیه، ولی در runtime از DB می‌خوانند.
- Configuration ثابت برنامه (مثلاً port‌ها) — این Infrastructure است، نه Business.

### مکانیزم:
- هر form/workflow/rule جدید باید در Kernel ثبت شود.
- Architecture Test: هیچ فایل در `pages/` نباید مستقیم `BUILTIN_*` را برای logic استفاده کند (فقط برای seed).

---

## اصل ۶ — هر Migration باید قابل Rollback باشد

> **هیچ migrationی بدون rollback script پذیرفته نمی‌شود.**

### الگوی درست:
```sql
-- migration_001_add_column.sql
ALTER TABLE work_orders ADD COLUMN priority TEXT;

-- migration_001_rollback.sql
ALTER TABLE work_orders DROP COLUMN IF EXISTS priority;
```

### چرا؟
1. **امنیت production:** اگر migration خراب کرد، سریع برگرد.
2. **CI/CD:** در صورت شکست، rollback خودکار.
3. **اعتماد تیم:** تغییر schema بدون ترس.

### استثنا (با توجیه در ADR):
- `DROP TABLE` برای جداول قدیمی (با backup اول).
- `ALTER TYPE` که داده از دست می‌دهد.

### مکانیزم:
- هر migration در `supabase/migrations/` باید هم‌نام با rollback در `supabase/migrations/rollback/` باشد.
- `npm run db:migrate -- --dry-run` باید بررسی کند rollback موجود است.
- در RC5: اسکریپت `db:rollback` برای اجرای rollback.

---

## اصل ۷ — هیچ Feature نباید Complexity Budget را نقض کند

> **هر قابلیت جدید باید سه سؤال را پاسخ دهد (ADR-010).**

### سه سؤال:
1. **آیا با هسته معماری هماهنگ است؟** (Domain/State Machine/Kernel/Event Bus/Logging)
2. **آیا معماری را قوی‌تر می‌کند یا پیچیده‌تر؟**
3. **آیا ADR قبلی وجود دارد که محدود کند؟**

### اگر پاسخ سؤال ۲ «پیچیده‌تر» بود:
- Feature رد می‌شود.
- یا به ADR جدید ارجاع داده می‌شود که چرا پیچیدگی توجیه‌پذیر است.

### مثال:
- ❌ «افزودن IoT» — پیچیدنده، رد.
- ❌ «افزودن AI/Predictive» — پیچیدنده، رد.
- ✅ «افزودن Asset Aggregate» — reuse الگوی موجود، قوی‌تر.
- ✅ «افزودن Rule Engine» — اگر از Kernel استفاده کند، قوی‌تر.

### مکانیزم:
- هر PR جدید باید در توضیحات، به这三 سؤال پاسخ دهد.
- Architecture Review در صورت نقض، reject می‌کند.

---

## اصل ۸ — هیچ Dependency چرخه‌ای مجاز نیست

> **گراف وابستگی باید DAG (Directed Acyclic Graph) باشد.**

### سطوح مجاز (به ترتیب):
```
UI (pages, components)
  ↓
Application (services)
  ↓
Domain (aggregate, entity, value object, domain service)
  ↓
Infrastructure (lib/rayApi, scripts/lib)
```

### قوانین:
- هر لایه فقط به لایه پایین‌تر وابسته باشد.
- **هیچ وابستگی به بالا مجاز نیست.**
- **هیچ وابستگی افقی مجاز نیست** (مثلاً `services/workflowEngine` نباید `services/auth` را import کند — اگر نیاز است، یک Domain Service بساز).

### مکانیزم:
- Architecture Test: `scripts/architecture-test.mjs` این را بررسی می‌کند.
- Metadata Kernel: `hasCycle()` برای dependency graph.

### استثنا:
- `services/` می‌تواند به `lib/` وابسته باشد (lib زیرساخت است).
- `domain/` فقط به `domain/shared/` وابسته باشد (نه به `domain/work-order` از `domain/asset`).

---

## اصل ۹ — هر ماژول باید Architecture Test داشته باشد

> **هر ماژول جدید، باید قوانین معماری خود را در Architecture Test ثبت کند.**

### الگوی درست:
وقتی `domain/inventory/` اضافه می‌شود:
1. قانون جدید در `architecture-test.mjs`: `INVENTORY_AGGREGATE_NO_DB`
2. قانون جدید: `INVENTORY_NO_REACT`
3. اجرا: `npm run test:architecture`

### چرا؟
1. **Self-documenting:** قوانین ماژول در تست مستند شده.
2. **Enforcement:** نقض فوراً شناسایی می‌شود.
3. **Onboarding:** توسعه‌دهنده جدید قوانین را از تست می‌خواند.

### مکانیزم:
- هر PR که ماژول جدید اضافه می‌کند، باید architecture test هم اضافه کند.
- CI: `test:architecture` باید PASS باشد.

---

## اصل ۱۰ — هر قابلیت جدید باید قابلیت حذف شدن هم داشته باشد

> **هیچ قابلیتی نباید آن‌قدر در هم تنیده باشد که نتوان آن را حذف کرد.**

### معیار «قابلیت حذف»:
- اگر قابلیت X را حذف کردیم:
  - آیا بقیه سیستم کار می‌کند؟ (شاید با degraded mode)
  - آیا DB schema نیاز به تغییر دارد؟ (نه، مگر با migration)
  - آیا فایل‌های دیگر نیاز به تغییر دارند؟ (حداقل)

### الگوی درست:
- Feature Flags برای فعال/غیرفعال کردن.
- Event-driven communication (نه direct call).
- Modular structure (هر feature در پوشه خودش).

### الگوی غلط:
- قابلیتی که در ۲۰ فایل پخش شده باشد.
- قابلیتی که schema مشترک با قابلیت دیگر دارد (بدون جداسازی).

### چرا؟
1. **Experimentation:** می‌توانیم قابلیتی را آزمایش کنیم و اگر نشد، حذف کنیم.
2. **A/B Testing:** در آینده.
3. **Simplification:** وقتی قابلیتی دیگر needed نیست، حذف آسان.

---

## اصل ۱۱ — هیچ تصمیم معماری نباید فقط به خاطر محدودیت ابزار یا AI گرفته شود

> **معماری باید مستقل از Cursor، GLM، ChatGPT یا هر ابزار دیگری باشد. ابزارها عوض می‌شوند. معماری نباید تغییر کند.**

### تعریف «تصمیم وابسته به ابزار»:
- انتخاب الگو چون «AI راحت‌تر آن را تولید می‌کند»
- پرهیز از abstraction چون «Cursor در کد flat بهتر عمل می‌کند»
- انتخاب library چون «GLM آن را می‌شناسد»
- نگه‌داشتن کد بد چون «ابزار در refactor اشتباه می‌کند»

### اصل:
هر تصمیم معماری باید **بر اساس merit فنی** گرفته شود:
1. **آیا این الگو مشکل را حل می‌کند؟** (نه «آیا AI آن را می‌فهمد؟»)
2. **آیا این library بهترین انتخاب است؟** (نه «پیشنهاد ابزار بود»)
3. **آیا این abstraction ارزش پیچیدگی‌اش را دارد؟** (نه «ابزار با کد ساده‌تر کار می‌کند»)
4. **آیا یک مهندس جدید (بدون AI) می‌تواند این را درک کند؟**

### مکانیزم:
- هر ADR باید بخش «Tool Independence» داشته باشد: «چرا این تصمیم مستقل از ابزار است؟»
- اگر تصمیمی صرفاً به دلیل محدودیت ابزار گرفته شد، باید در ADR مستند شود و در اولین فرصت اصلاح گردد.
- Code Review باید بپرسد: «اگر فردا GLM نبود، این کد قابل نگهداری است؟»

### نشانه‌های نقض:
- کد بدون کامنت یا ADR، فقط «چون کار می‌کرد»
- الگوهای نامتداول که فقط AI آن‌ها را تولید می‌کند
- عدم تطابق با استانداردهای صنعتی (SOLID، DDD، Clean Architecture)
- وابستگی به idiom خاص یک ابزار

### استثنا (با توجیه صریح):
- اگر واقعاً محدودیت ابزار وجود دارد (مثلاً Cursor token limit)، باید با ADR توجیه شود و **یک issue برای اصلاح** باز شود.

---

## اصلاحیه‌ها (Amendments)

هر تغییر در این Constitution نیاز به **Amendment** دارد:

| شماره | عنوان | تاریخ | تأیید کننده |
|---|---|---|---|
| ۱ | ایجاد Constitution | RC4 | CTO + Lead Dev |
| ۲ | افزودن اصل ۱۱ (استقلال از ابزار) | RC4 (Phase 5) | CTO پیشنهاد داد |
| ۳ | ADR Policy — جلوگیری از ADR Inflation | RC4 (Phase 6) | CTO پیشنهاد داد |
| ۴ | تغییر KPI از فنی به عملیاتی + Architectural Drift Check | RC4 (Phase 7) | CTO Final Review |

### Amendment 3: ADR Policy

**Date:** RC4 Phase 6
**Reason:** CTO هشدار داد: «ADR نباید تبدیل به دفتر خاطرات پروژه شود. مستندسازی بیشتر از توسعه.»
**Change:** هر ADR جدید باید حداقل **یکی از سه شرط** را داشته باشد:

#### شرط ۱: تغییر Architectural Boundary
ADR که مرز معماری را تغییر می‌دهد یا تعریف می‌کند.
- مثال: ADR-011 (Aggregate Boundary)، ADR-019 (Bounded Context)
- غیرمثال: «اضافه کردن فیلد به جدول»

#### شرط ۲: Trade-off مهم
ADR که بین گزینه‌های با پیامدهای متفاوت انتخاب می‌کند.
- مثال: ADR-005 (At-Least-Once vs Exactly-Once)، ADR-012 (Multi-Tenant timing)
- غیرمثال: «استفاده از bcrypt برای password»

#### شرط ۳: تصمیم برگشت از آن سخت
ADR که پس از پیاده‌سازی، برگشت از آن پرهزینه است.
- مثال: ADR-003 (DDD)، ADR-019 (Bounded Context)
- غیرمثال: «تغییر نام متغیر»

#### مکانیزم:
- قبل از نوشتن ADR، بپرس: «کدام شرط؟»
- اگر هیچ‌کدام: **ADR ننویس** — در کامنت کد یا README توضیح بده.
- Audit هفتگی: ADRهایی که هیچ شرطی ندارند، به README منتقل شوند.

#### Audit موجود (Phase 6):
بررسی ۲۴ ADR فعلی — همه حداقل یک شرط دارند. ولی از این به بعد، سخت‌گیرانه‌تر.

**Impact:** کاهش ADR Inflation. تمرکز بر ADRهای واقعاً مهم.

### Amendment 4: تغییر KPI از فنی به عملیاتی + Architectural Drift Check

**Date:** RC4 Phase 7 (Final CTO Review)
**Reason:** CTO گفت:
> «از این به بعد این شاخص‌ها دیگر اهمیت درجه دوم دارند: تعداد ADR، تعداد تست، تعداد Pattern، تعداد Engine.
> شاخص‌های اصلی باید این‌ها باشند: میانگین زمان ثبت خرابی، MTTR، MTBF، درصد PM به‌موقع، درصد اجرای Work Order، زمان پاسخ Workflow، زمان پیدا کردن قطعه، زمان ایجاد گزارش، رضایت اپراتور، رضایت مدیر نگهداری.»

و:
> «دشمن پروژه از امروز فرسایش تدریجی است. هر PR باید جواب دهد: آیا این تغییر معماری را حفظ کرده یا یک استثنای جدید ایجاد کرده است؟»

**Change ۱: KPI عملیاتی**

از این به بعد، KPI اصلی پروژه این‌ها هستند (به ترتیب اولویت):

| KPI | تعریف | هدف |
|---|---|---|
| میانگین زمان ثبت خرابی | از گزارش تا ثبت WO | کاهش |
| MTTR | Mean Time To Repair | کاهش |
| MTBF | Mean Time Between Failures | افزایش |
| درصد PM به‌موقع | PM‌های انجام‌شده در زمان مقرر | > ۹۰٪ |
| درصد اجرای Work Order | WO‌های کامل‌شده / کل | > ۸۵٪ |
| زمان پاسخ Workflow | از ارجاع تا اقدام | < ۲۴ ساعت |
| زمان پیدا کردن قطعه | جستجو تا یافتن | < ۳۰ ثانیه |
| زمان ایجاد گزارش | از درخواست تا تولید | < ۱ دقیقه |
| رضایت اپراتور | نظرسنجی | > ۴/۵ |
| رضایت مدیر نگهداری | نظرسنجی | > ۴/۵ |

KPI‌های فنی (ADR count، test count، pattern count) دیگر شاخص موفقیت نیستند — فقط شاخص سلامت ثانویه.

**Change ۲: Architectural Drift Check (الزامی در هر PR)**

هر Pull Request باید در PR Template به این سؤال پاسخ دهد:

> «آیا این تغییر معماری را حفظ کرده یا یک استثنای جدید ایجاد کرده است؟»

- اگر **حفظ کرد**: PR قابل پذیرش.
- اگر **استثنای جدید**: باید توجیه کند (چه درد واقعی؟ چه زمانی حذف؟).

بدون پاسخ به این سؤال، PR reject می‌شود.

**Change ۳: سؤال ارزش عملیاتی**

هر PR باید پاسخ دهد:

> «اگر من مدیر تعمیرات این کارخانه باشم، آیا فردا صبح واقعاً از این قابلیت استفاده می‌کنم؟»

اگر پاسخ «نه» است، PR نباید باز شود.

**Impact:**
- جلوگیری از Architectural Drift.
- تمرکز بر ارزش عملیاتی، نه فنی.
- مسئولیت تصمیم‌گیری از معمار به داده‌های واقعی کارخانه منتقل می‌شود.

### فرمت Amendment:
```markdown
## Amendment-X: عنوان
**Date:** ...
**Reason:** ...
**Change:** ...
**Impact:** ...
```

---

## تعهد نهایی

این Constitution توسط تیم معماری رای‌نو **پذیرفته** شده است. هر توسعه‌دهنده‌ای که روی پروژه کار می‌کند، باید این سند را خوانده باشد و به آن پایبند باشد.

> «معیار موفقیت دیگر 'چند قابلیت اضافه شد' نیست؛ معیار این است که هر قابلیت جدید، معماری را قوی‌تر کند، نه پیچیده‌تر.»

— CTO

---

**نسخه:** 1.0
**تاریخ:** RC4
**وضعیت:** Active
