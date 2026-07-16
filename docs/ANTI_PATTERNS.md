# 🚫 ANTI_PATTERNS — چیزهایی که در NewRay نباید اتفاق بیفتند

> **این سند ممنوعیت‌های پروژه را تعریف می‌کند.**
>
> توسعه‌دهندگان معمولاً می‌دانند «چه کار باید بکنند». ولی گاهی مهم‌تر است بدانند «چه کارهایی ممنوع است».
>
> هر مورد در این سند، نقض مستقیم Constitution یا ADR است.

---

## ۱. Business Logic داخل Component ❌

**ممنوع:** نوشتن قوانین تجاری در `pages/*.tsx` یا `components/*.tsx`.

```tsx
// ❌ ممنوع
const WorkOrderList = () => {
  const handleComplete = (wo) => {
    if (wo.status === 'CLOSED') return;           // قانون در UI
    if (wo.laborHours === 0) return;               // قانون در UI
    if (wo.priority === 'CRITICAL' && !wo.assignee) return; // قانون در UI
  };
};

// ✅ درست
const WorkOrderList = () => {
  const handleComplete = (wo) => {
    const result = executeWorkOrderTransition({...}); // قانون در Aggregate
    if (!result.ok) toast.error(result.error.message);
  };
};
```

**تشخیص:** هر `if` روی `status`، `laborHours`، `priority` در UI = نقض.
**Architecture Test:** `UI_NO_BUSINESS_RULES` این را بررسی می‌کند.
**Reference:** Constitution اصل ۳ و ۴، ADR-003.

---

## ۲. مستقیم Query زدن از UI ❌

**ممنوع:** `pages/` یا `components/` نباید مستقیم `api.from('table').select()` صدا بزنند.

```tsx
// ❌ ممنوع
const WorkOrderList = () => {
  const { data } = await api.from('work_orders').select('*'); // مستقیم
};

// ✅ درست
const WorkOrderList = () => {
  const { data } = useWorkOrders(); // از service
};
// یا
const { data } = await workOrderRepo.search({...}); // از repository
```

**تشخیص:** هر `api.from(` در `pages/` یا `components/` = نقض.
**Reference:** ADR-003 (DDD)، ADR-017 (DI Purity).

---

## ۳. استفاده از `any` بدون توجیه ❌

**ممنوع:** `: any`، `as any`، `<any>` بدون کامنت توجیه‌کننده.

```typescript
// ❌ ممنوع
function process(data: any) { ... }
const result = response as any;

// ✅ درست (با توجیه)
// NOTE: any used because third-party API doesn't have types yet
function process(data: any) { ... }

// ✅ بهتر
interface ProcessData { id: string; status: string; }
function process(data: ProcessData) { ... }
```

**تشخیص:** Fitness Function `ANY_TYPES_COUNT` این را شمارش می‌کند.
**هدف:** کاهش ۲۰٪ در هر فاز.
**Reference:** Constitution اصل ۱۱ (استقلال از ابزار — `any` نشانه تنبلی AI).

---

## ۴. God Service ❌

**ممنوع:** Service که بیش از ۵۰۰ خط یا ۲۰ متد public دارد.

```typescript
// ❌ ممنوع
class WorkOrderService {
  // ۳۰ متد
  createWorkOrder() { ... }
  updateWorkOrder() { ... }
  deleteWorkOrder() { ... }
  assignWorkOrder() { ... }
  completeWorkOrder() { ... }
  cancelWorkOrder() { ... }
  // ... ۲۴ متد دیگر
}

// ✅ درست
class WorkOrderCommandService {  // فقط commands
  create() { ... }
  update() { ... }
  delete() { ... }
}

class WorkOrderQueryService {  // فقط queries
  findById() { ... }
  search() { ... }
  count() { ... }
}
```

**تشخیص:** Fitness Function `FILE_SIZE` و `CYCLOMATIC_COMPLEXITY`.
**Reference:** ADR-016 (Repository Anti-Bloat — همین اصل برای service).

---

## ۵. Cross-Context Database Access ❌

**ممنوع:** یک Bounded Context مستقیم به جدول Context دیگر دسترسی داشته باشد.

```typescript
// ❌ ممنوع
// در Maintenance Context
await api.from('inventory_items').select('*'); // مستقیم به Inventory

// ✅ درست
// از طریق Event Bus
eventBus.publish('work_order.parts_used', { items: [...] });
// Inventory Context گوش می‌دهد و خودش را به‌روز می‌کند.
```

**تشخیص:** Architecture Test (در RC5 اضافه می‌شود): `NO_CROSS_CONTEXT_DB_ACCESS`.
**Reference:** ADR-019 (Bounded Context).

---

## ۶. Copy-Paste Ruleها ❌

**ممنوع:** همان قانون تجاری در چند جا تکرار شود.

```typescript
// ❌ ممنوع
// در WorkOrders.tsx
if (wo.laborHours === 0 && wo.status === 'IN_PROGRESS') {
  // نمی‌تواند complete شود
}

// در WorkOrderList.tsx
if (wo.laborHours === 0 && wo.status === 'IN_PROGRESS') {
  // نمی‌تواند complete شود (تکرار!)
}

// در workOrderService.ts
if (wo.laborHours === 0 && wo.status === 'IN_PROGRESS') {
  // تکرار سوم!
}

// ✅ درست
// فقط در WorkOrderAggregate.complete()
complete(): Result<void> {
  if (this._laborHours === 0) {
    return err(invariantViolation('ساعت کار لازم است'));
  }
  // ...
}
```

**تشخیص:** Code review. هر قانون در یک مکان.
**Reference:** Constitution اصل ۴، ADR-003 (DDD).

---

## ۷. Hardcoded Permission ❌

**ممنوع:** قوانین دسترسی در کد hardcoded شوند.

```typescript
// ❌ ممنوع
if (user.role === 'ADMIN') { ... }
if (user.role === 'MANAGER' && wo.priority !== 'CRITICAL') { ... }

// ✅ درست (در آینده — Metadata Driven)
const canApprove = permissionEngine.check({
  user,
  action: 'APPROVE',
  entity: wo,
  // قوانین از Metadata Kernel
});
```

**تشخیص:** هر `user.role ===` در کد = کاندید برای migration به Metadata.
**Reference:** ADR-024 (Metadata Driven Runtime Level 3).

---

## ۸. Feature Flag دائمی ❌

**ممنوع:** Feature Flag که هیچ‌وقت حذف نمی‌شود.

```typescript
// ❌ ممنوع
if (featureFlags.useNewWorkOrderFlow) {
  // ... کد جدید
} else {
  // ... کد قدیمی (که باید حذف شده بود)
}
// Flag برای همیشه باقی می‌ماند

// ✅ درست
// Flag موقت — با deadline
const FEATURE_FLAG = {
  useNewWorkOrderFlow: {
    enabled: true,
    expiresAt: '2024-06-01', // deadline حذف
    cleanupIssue: '#123',
  },
};
```

**تشخیص:** Audit ماهانه feature flags. هر flag باید deadline داشته باشد.
**Reference:** Constitution اصل ۱۰ (قابلیت حذف).

---

## ۹. مستقیم Aggregate دیگر را تغییر دادن ❌

**ممنوع:** WorkOrder مستقیم Asset را تغییر دهد.

```typescript
// ❌ ممنوع
class WorkOrderAggregate {
  complete(assetRepo: AssetRepository) {
    const asset = await assetRepo.findById(this.assetId);
    asset.markMaintenanceDone(); // مستقیم!
    await assetRepo.save(asset);
  }
}

// ✅ درست
class WorkOrderAggregate {
  complete() {
    // فقط event منتشر کن
    this.raise(workOrderEvent('completed', ...));
  }
}
// Handler در infra به event گوش می‌دهد
```

**تشخیص:** Architecture Test `AGGREGATE_BOUNDARY`.
**Reference:** ADR-011 (Aggregate Boundary)، Constitution اصل ۲.

---

## ۱۰. مستقیم DB را از Domain صدا زدن ❌

**ممنوع:** Aggregate مستقیم `pg` یا `supabase` را import کند.

```typescript
// ❌ ممنوع
import { pool } from 'pg';

class WorkOrderAggregate {
  async save() {
    await pool.query('INSERT INTO ...'); // مستقیم!
  }
}

// ✅ درست
// Aggregate از Repository interface استفاده می‌کند
// پیاده‌سازی در infra/
```

**تشخیص:** Architecture Test `DOMAIN_NO_DB` و `AGGREGATE_NO_DB`.
**Reference:** ADR-003 (DDD)، Constitution اصل ۴.

---

## ۱۱. Service به Service وابستگی افقی ❌

**ممنوع:** یک service مستقیم service دیگر را import کند.

```typescript
// ❌ ممنوع
// services/cartableQueries.ts
import { workflowEngine } from './workflowEngine';
import { cartableReads } from './cartableReads';

// ✅ درست
// یا از طریق Event Bus
// یا از طریق Domain Service
// یا Constructor Injection
```

**تشخیص:** Architecture Test `SERVICE_NO_HORIZONTAL_COUPLING` (الان WARNING — هدف: ۰).
**Reference:** Constitution اصل ۸، ADR-017 (DI Purity).

---

## ۱۲. `new` کردن Repository در UI ❌

**ممنوع:** در `pages/` یا `components/` مستقیم Repository را `new` کنیم.

```typescript
// ❌ ممنوع
const WorkOrderList = () => {
  const repo = new PostgresWorkOrderRepository(); // مستقیم!
};

// ✅ درست
const WorkOrderList = () => {
  const repo = container.resolve(DI_TOKENS.WORK_ORDER_REPOSITORY);
};
// یا از طریق hook
```

**تشخیص:** Architecture Test `USE_DI_CONTAINER`.
**Reference:** ADR-017 (DI Purity).

---

## ۱۳. TODO بدون Issue ❌

**ممنوع:** `// TODO: fix this` بدون link به issue.

```typescript
// ❌ ممنوع
// TODO: handle error properly

// ✅ درست
// TODO(#123): handle error properly — see issue for context
```

**تشخیص:** Fitness Function `TODO_COUNT` شمارش می‌کند.
**Reference:** Constitution اصل ۹.

---

## ۱۴. تست بدون Assert ❌

**ممنوع:** تست که فقط اجرا می‌کند ولی چیزی assert نمی‌کند.

```typescript
// ❌ ممنوع
it('should work', () => {
  const result = doSomething();
  // هیچ assert‌ای!
});

// ✅ درست
it('should work', () => {
  const result = doSomething();
  expect(result.ok).toBe(true);
  expect(result.value).toBeDefined();
});
```

**تشخیص:** Code review.
**Reference:** ADR-009 (Test Strategy).

---

## ۱۵. Migration بدون Rollback ❌

**ممنوع:** Schema migration بدون rollback script.

```sql
-- ❌ ممنوع
-- migration_001.sql
ALTER TABLE work_orders ADD COLUMN priority TEXT;
-- rollback موجود نیست

-- ✅ درست
-- migration_001.sql
ALTER TABLE work_orders ADD COLUMN priority TEXT;
-- migration_001_rollback.sql
ALTER TABLE work_orders DROP COLUMN IF EXISTS priority;
```

**تشخیص:** Audit migration‌ها — هر migration باید rollback هم‌نام داشته باشد.
**Reference:** Constitution اصل ۶.

---

## 📋 خلاصه

| # | Anti-Pattern | تشخیص |
|---|---|---|
| ۱ | Business Logic در UI | Architecture Test |
| ۲ | مستقیم Query از UI | Code Review |
| ۳ | `any` بدون توجیه | Fitness Function |
| ۴ | God Service | Fitness Function |
| ۵ | Cross-Context DB Access | Architecture Test |
| ۶ | Copy-Paste Ruleها | Code Review |
| ۷ | Hardcoded Permission | Code Review |
| ۸ | Feature Flag دائمی | Audit |
| ۹ | Aggregate مستقیم Aggregate | Architecture Test |
| ۱۰ | Domain مستقیم DB | Architecture Test |
| ۱۱ | Service وابستگی افقی | Architecture Test |
| ۱۲ | `new` Repository در UI | Architecture Test |
| ۱۳ | TODO بدون Issue | Fitness Function |
| ۱۴ | تست بدون Assert | Code Review |
| ۱۵ | Migration بدون Rollback | Audit |

---

## 🎯 استفاده

هر توسعه‌دهنده قبل از PR باید این لیست را مرور کند. Code Review باید هر مورد را چک کند.

**اگر نقضی دیدید:**
1. در PR comment کنید (با link به این سند)
2. اگر نقض بحرانی است: PR را reject کنید
3. اگر نقض minor است: issue باز کنید برای اصلاح

---

**نکته نهایی:** این سند زنده است. اگر anti-pattern جدید کشف شد، اضافه کنید. ولی هر افزودنی باید با ADR یا Constitution مرتبط باشد — نه سلیقه شخصی.

**Reference:** Constitution اصل ۹ (هر ماژول باید Architecture Test داشته باشد).
