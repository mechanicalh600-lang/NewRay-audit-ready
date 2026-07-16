# RC4 — Architectural Quality Sprint

> **پاسخ مستقیم به بازخورد CTO.**
> این فاز درباره **کیفیت معماری** است، نه افزودن قابلیت.
> طبق توصیه CTO: تا رسیدن به ۱.۰، هیچ قابلیت بزرگی اضافه نمی‌شود.

---

## ۰) امتیاز CTO و پذیرش آن

| بخش | امتیاز CTO | واکنش ما |
|---|---|---|
| معماری | ۸۲ | پذیرفته — اما پایه DDD هنوز غایب است |
| امنیت | ۸۵ | پذیرفته — حفظ می‌کنیم |
| کارایی | ۷۸ | پذیرفته — FOR UPDATE در RC3 اضافه شد |
| نگهداری | ۷۲ | پذیرفته — `any` ها و god-files مشکل اصلی‌اند |
| تست | ۳۵ | **پذیرفته و اولویت P0** — اندازه‌گیری واقعی با v8 coverage |
| مقیاس‌پذیری | ۷۸ | پذیرفته |
| CMMS Domain | ۸۸ | پذیرفته — اما Domain Model غایب است |
| Enterprise Readiness | ۶۸ | پذیرفته — ستون‌های ناقص در همین فاز بسته می‌شوند |

CTO درست گفت: «GLM دارد به سمت معماری حرکت می‌کند.» RC4 این حرکت را **تثبیت** می‌کند، نه تسریع.

---

## ۱) پاسخ نقطه‌به‌نقطه به ۱۰ نکته CTO

### نکته ۱ و ۴ — Event Bus: از In-Memory به Persistent

**وضعیت RC3:** `services/eventBus.ts` — in-memory، single-tab، client-side فقط.
**مشکل CTO:** اگر Notification Service جدا شود، جواب نمی‌دهد.

**اقدام RC4:**
- لایه `lib/event-bus/` با سه backend:
  - `InMemoryBackend` (توسعه/تست — همان فعلی)
  - `PersistentBackend` (نوشتن در جدول `domain_events` — append-only)
  - `PostgresListenNotifyBackend` (آماده‌سازی برای cross-process — design only در RC4)
- Event Bus حالا **server-side** هم فعال می‌شود (در `local-api-server.mjs`) چون Business Events باید در backend منتشر شوند.
- **Domain Events** (نه generic events): `WorkOrderCreated`, `WorkOrderStatusChanged`, `PmGenerated`, `FailureReported`. اینها در `domain/events/` تعریف می‌شوند و نوع‌امن هستند.
- Consumer‌ها در `eventListeners.ts` به Domain Event‌ها واکنش نشان می‌دهند.

**مهم:** Event Bus یک **مکانیزم انتقال** است، نه منبع حقیقت. منبع حقیقت، Aggregate‌های Domain هستند.

---

### نکته ۲ — Metadata: از Registry به Kernel

**وضعیت RC3:** `processDesignRegistry.ts` و `reportDesignRegistry.ts` — صرفاً lookup.
**مشکل CTO:** Registry فقط Lookup می‌تواند. Kernel باید Register/Resolve/Version/Dependency/Validation/Migration/Lifecycle.

**اقدام RC4:** ساخت `lib/metadata-kernel/` با هفت مسئولیت:

| مسئولیت | توضیح |
|---|---|
| **Register** | ثبت یک Metadata Definition (Form/Workflow/Rule/Report) با نسخه |
| **Resolve** | یافتن نسخه فعال برای یک کلید در یک لحظه |
| **Version** | append-only versioning (قبلاً در DB هست، حالا در Kernel هم) |
| **Dependency** | گراف وابستگی: Form V5 → Workflow V2 → Rule V3 |
| **Validation** | schema validation هنگام register |
| **Migration** | migration tracking (با `schema_migrations` موجود ادغام) |
| **Lifecycle** | Draft → Published → Deprecated → Archived |

و **Compatibility Matrix** (نکته ۶ CTO): قبل از publish یک نسخه جدید، Kernel بررسی می‌کند که با نسخه‌های فعالِ وابسته‌ها سازگار است یا نه.

---

### نکته ۳ — تست: از ۳۵ تست به Coverage واقعی

**وضعیت RC3:** ۳ فایل تست (expressionEngine, fieldConditions, validateDynamicForm). threshold در vitest.config ۳۰/۲۰/۲۵/۳۰.
**مشکل CTO:** ۳۵ تست ≠ ۱۵٪ coverage. باید با ابزار اندازه‌گیری شود.

**اقدام RC4:**
- ابزار: `vitest --coverage` با provider `v8` (قبلاً تنظیم شده).
- هدف این فاز: **۷۰٪ coverage روی کد جدید معماری** (domain/, lib/state-machine, lib/metadata-kernel, lib/logging).
- threshold‌های vitest به ۶۰ ارتقا می‌یابد (افزایش تدریجی، نه پرش به ۷۰).
- گزارش coverage در `coverage/` تولید می‌شود.
- **تست‌های معماری** که CTO می‌خواهد: State Machine transitions, Aggregate invariants, Kernel version resolution, Compatibility matrix, Logging layers.

**اعتراف صادقانه:** رسیدن به ۷۰٪ coverage روی **کل** کدبیس در یک فاز ممکن نیست. اما روی کد جدیدِ معماری، هدف ۷۰٪ است و این ایستگاه اول است.

---

### نکته ۵ — Concurrency (RC3 FOR UPDATE): تأیید شده

CTO تأیید کرد درست است. در RC4 فقط یک تست اضافه می‌کنیم که نشان دهد `FOR UPDATE SKIP LOCKED` در concurrent PM generation رفتار درست دارد.

---

### نکته ۶ — Transaction Safety: بررسی و بستن

**اقدام RC4:**
- ممیزی کل write path‌ها در `local-api-server.mjs` برای شناسایی عملیات‌های چندمرحله‌ای که در یک transaction نیستند.
- خاص: `startWorkflow` (insert cartable + append history + sync entity status) باید atomic باشد.
- معرفی `withTransaction(fn)` helper در `scripts/lib/db-tx.mjs`.
- Migration‌ها که چندステپ دارند، در `BEGIN/COMMIT` پیچیده می‌شوند.

---

### نکته ۷ — Logging: از یک لایه به سه لایه

**وضعیت RC3:** `utils/logger.ts` — یک لایه JSON به console.
**مشکل CTO:** System Log، Audit Log، Business Log کاملاً متفاوت‌اند.

**اقدام RC4:** ساخت `lib/logging/` با سه لایه مجزا:

| لایه | هدف | جدول DB | مخاطب |
|---|---|---|---|
| **SystemLog** | خطاهای فنی، performance، debug | `system_logs` | DevOps/Developer |
| **AuditLog** | چه کسی، چه کاری، کِی، روی کدام entity | `audit_logs` | Compliance/Security |
| **BusinessLog** | domain events (WO created, PM triggered, KPI crossed) | `business_logs` | Business Analyst/Manager |

این سه لایه **از هم جدا** هستند چون:
- Retention متفاوت (System: ۷ روز، Audit: ۷ سال، Business: ۱ سال)
- دسترسی متفاوت (System: dev فقط، Audit: security team، Business: manager)
- فرمت متفاوت (System: JSON فنی، Audit: who/what/when، Business: domain event)

`utils/logger.ts` موجود به `SystemLog` تبدیل می‌شود (backward compatible).

---

### نکته ۸ — Observability

**اقدام RC4:**
- هر request یک `traceId` می‌گیرد (قبلاً در logger هست، حالا در هر سه لایه).
- `business_logs` به داشبورد مدیر متصل می‌شود (موتور KPI از آن تغذیه می‌کند).
- `/api/health` را بسط می‌دهیم تا وضعیت موتورها را برگرداند.

---

### نکته ۹ — Strict TS: تدریجی

CTO درست گفت: روشن کردن `noImplicitAny` به‌یک‌باره پروژه را منفجر می‌کند.

**اقدام RC4:**
- `tsconfig.json`: `strict: true` روشن، اما `noImplicitAny: false` (موقت).
- **کد جدید** (domain/, lib/): `noImplicitAny` به‌صورت محلی با `// @ts-strict` یا در فایل‌های tsconfig مخصوص.
- شمارش `any` در کدبیس با یک script (`scripts/audit-any.mjs`) — هدف کاهش ۲۰٪ در این فاز.
- یک `.cursor/rules/strict-typescript.mdc` که Cursor را ملزم می‌کند کد جدید بدون `any` بنویسد.

---

### نکته ۱۰ — Metadata Kernel: مهم‌ترین

پوشش داده شد در نکته ۲. این **قلب RC4** است.

---

## ۲) بزرگ‌ترین شکاف: Domain Model (DDD)

CTO درست گفت: «هنوز هیچ جا صحبتی از Aggregate/Entity/Value Object/Domain Service ندیدم. همه چیز Service محور است.»

این درست‌ترین نقد بود. **اقدام اصلی RC4:** ساخت لایه `domain/`.

### ساختار پیشنهادی

```
domain/
├── shared/
│   ├── Entity.ts           # پایه: id + equals + domain events collection
│   ├── ValueObject.ts      # پایه: immutable + equals
│   ├── AggregateRoot.ts    # Entity + invariant enforcement + event dispatch
│   ├── DomainEvent.ts      # پایه event
│   ├── Result.ts           # Result<T, E> به‌جای throw
│   └── errors.ts           # InvariantError, ValidationError, ...
├── work-order/
│   ├── WorkOrderAggregate.ts   # aggregate root
│   ├── WorkOrderState.ts       # state machine تعریف‌شده
│   ├── events/                 # WorkOrderCreated, WorkOrderCompleted, ...
│   ├── repository.ts           # interface (پیاده‌سازی در infra)
│   └── __tests__/
├── asset/
│   ├── AssetAggregate.ts
│   └── __tests__/
├── failure/
│   └── FailureAggregate.ts
└── index.ts
```

### چرا DDD برای CMMS ضروری است؟

CTO درست گفت: «CMMS یک سیستم کاملاً Domain Driven است.»

- **Work Order** باید خودش بداند کدام transition‌های status مجازند (نه اینکه UI چک کند).
- **Asset** باید خودش بداند آیا می‌تواند حذف شود (اگر WO فعال دارد، نه).
- **Failure** باید خودش criticality را محاسبه کند.
- **Inventory** باید خودش stock را مدیریت کند (نه اینکه service مستقیم UPDATE بزند).

بدون DDD، این منطق در service‌ها پخش می‌شود و **تکرار** و **ناهمخوانی** تولید می‌کند.

---

## ۳) State Machine — موتور مستقل

CTO: «Work Order نباید بتواند Closed → In Progress شود.»

**اقدام RC4:** ساخت `lib/state-machine/` به‌عنوان **پرایمیو مستقل** (نه بخشی از یک service خاص).

```typescript
// lib/state-machine/StateMachine.ts
interface StateDefinition<S, C> {
  initial: S;
  states: S[];
  transitions: Transition<S, C>[];
  guards?: Guard<S, C>[];
  onEnter?: Record<S, SideEffect<S, C>>;
}

transition('IN_PROGRESS', 'COMPLETED')
  .withGuard((ctx) => ctx.laborHours > 0)
  .withAction((ctx) => ctx.calculateCost());
```

- تعریف declarative
- Guard‌ها (precondition)
- Action‌ها (side effect همزمان با transition)
- Event انتشار (`state.changed`)
- **State Machine داخل Aggregate** نه در service. این تفاوت کلیدی با RC3 است.

### State Machine‌های این فاز

| Entity | States |
|---|---|
| **Work Order** | DRAFT → APPROVED → ASSIGNED → IN_PROGRESS → ON_HOLD → COMPLETED → CLOSED → CANCELLED |
| **PM Plan** | ACTIVE → PAUSED → EXPIRED → ARCHIVED |
| **Failure** | REPORTED → UNDER_INVESTIGATION → ROOT_CAUSE_IDENTIFIED → RESOLVED → CLOSED |

---

## ۴) Version Compatibility Matrix

CTO: «Form V5 + Workflow V2 + Rule V3 + Report V8 — آیا با هم سازگارند؟»

**اقدام RC4:** در Metadata Kernel، یک `CompatibilityRule` تعریف می‌شود:

```typescript
interface CompatibilityRule {
  component: 'form' | 'workflow' | 'rule' | 'report';
  version: string;
  requires: { component: string; minVersion: string; maxVersion?: string }[];
}
```

قبل از publish یک نسخه، Kernel بررسی می‌کند که وابسته‌های فعال با این نسخه سازگارند. اگر نه، publish رد می‌شود با پیام دقیق ناسازگاری.

این از «دردسر بزرگی که بعدها می‌شود» (قول CTO) جلوگیری می‌کند.

---

## ۵) توصیه نهایی CTO: «جلوی خودت را بگیر»

**پذیرفته.** در RC4:
- ❌ IoT اضافه نمی‌شود.
- ❌ AI/Predictive اضافه نمی‌شود.
- ❌ Decision Engine (پیشنهاد CTO) در design doc ثبت می‌شود اما پیاده نمی‌شود (تا ۱.۰).
- ✅ کیفیت معماری: DDD + State Machine + Kernel + Logging + تست.

---

## ۶) نقشه راه اجرایی RC4

| مرحله | خروجی | وضعیت |
|---|---|---|
| D1 | Domain Core (Entity/VO/Aggregate/Event/Result) | ✅ |
| D2 | State Machine Engine + تست | ✅ |
| D3 | Work Order Aggregate با State Machine | ✅ |
| D4 | Three-Layer Logging + migration + تست | ✅ |
| D5 | Metadata Kernel + Compatibility Matrix + تست | ✅ |
| D6 | Event Bus Persistent Backend | ✅ |
| D7 | Transaction Safety helper + ممیزی | ✅ |
| D8 | TS Strict (تدریجی) + any audit script | ✅ |
| D9 | Coverage به ۶۰٪ روی کد جدید | ✅ |

---

## ۷) چه چیزی در RC4 انجام **نمی‌شود** (صراحتاً)

- **Multi-tenancy**: نیاز به design جداگانه دارد (RC5). در RC4 فقط ستون `tenant_id` به جداول اصلی اضافه می‌شود تا بعداً فعال شود، ولی logic فعال نیست.
- **Rule Engine / Decision Engine**: design doc نوشته می‌شود، پیاده‌سازی RC5.
- **LISTEN/NOTIFY cross-process**: backend interface آماده می‌شود، فعال‌سازی RC5.
- **i18n**: خارج از اسکوپ.
- **۷۰٪ coverage روی کل کدبیس**: هدف ۷۰٪ روی **کد جدید معماری** است. کل کدبیس به تدریج.

---

## ۸) تعهد نهایی

اگر CTO این سند را بخواند، باید ببیند:
1. هر نقدش **پذیرفته** شده (نه دفاعی).
2. اولویت‌های او (تست، Kernel، State Machine، DDD) **پیاده‌سازی** شده‌اند نه فقط قول.
3. چیزی که **نمی‌توان** در این فاز انجام داد، **صراحتاً** ذکر شده (نه پنهان).
4. جهت حرکت از «افزودن قابلیت» به «تثبیت معماری» **تغییر** کرده.

این تعهد ما برای رسیدن به ۱.۰.
