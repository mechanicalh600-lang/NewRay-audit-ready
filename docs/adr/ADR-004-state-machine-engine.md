# ADR-004: State Machine Engine مستقل

**Status:** Accepted
**Date:** RC4

## Context

CTO گفت: «Work Order نباید بتواند Closed → In Progress شود. Cancelled → Approved نباید مجاز باشد. اینها باید State Machine باشند.»

در RC3، این منطق در UI و service‌ها پخش بود — قابل فرسایش.

## Decision

ساخت `lib/state-machine/` به‌عنوان **پرایمیو مستقل** (نه بخشی از یک service).

## Reasons

1. **Reuse:** همان موتور برای WorkOrder, Asset, PM Plan, Purchase, Inventory, Request قابل استفاده است.
2. **Declarative:** تعریف states + transitions + guards، نه imperative if/else.
3. **Testability:** بدون DB قابل تست.
4. **Audit:** listener برای transition‌های موفق و ناموفق.

## Implementation

```typescript
const sm = new StateMachineBuilder<WorkOrderState, WorkOrderContext>()
  .setInitial('DRAFT')
  .addStates('DRAFT', 'SUBMITTED', 'APPROVED', ...)
  .addTransition({
    from: 'IN_PROGRESS',
    to: 'COMPLETED',
    trigger: 'complete',
    guard: (ctx) => ctx.laborHours > 0,  // precondition
    guardMessage: 'برای تکمیل، باید ساعت کار ثبت شده باشد.',
    action: (ctx) => { /* side effect */ },
  })
  .build();
```

ویژگی‌ها:
- **Guard:** precondition برای transition
- **Action:** side effect همزمان
- **Listener:** برای audit/logging
- **restoreState:** برای بازسازی از snapshot
- **availableTriggers:** برای UI

## State Machine‌های برنامه‌ریزی‌شده

| Entity | States |
|---|---|
| WorkOrder | DRAFT → SUBMITTED → APPROVED → ASSIGNED → IN_PROGRESS → ON_HOLD → COMPLETED → CLOSED / CANCELLED |
| Asset | ACTIVE → IN_MAINTENANCE → DECOMMISSIONED → DISPOSED |
| PM Plan | ACTIVE → PAUSED → EXPIRED → ARCHIVED |
| Purchase | DRAFT → SUBMITTED → APPROVED → ORDERED → RECEIVED → CLOSED |
| Inventory Item | IN_STOCK → RESERVED → ISSUED → CONSUMED |
| Request | DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED → REJECTED → FULFILLED |

## Consequences

### مثبت:
- منطق وضعیت متمرکز، قابل تست.
- جلوگیری از transition نامعتبر (CTO's concern).
- Audit همه transition‌ها.

### منفی:
- هر aggregate نیاز به تعریف state machine دارد.
- افزایش کد boilerplate (اما با builder، کمتر).

## Alternatives Considered

### XState (کتابخانه خارجی)
- **رد شد چون:** overhead زیاد، نیاز به actor model، برای CMMS overkill.

### منطق در service (status field + if/else)
- **رد شد چون:** فرسایش، تکرار، non-testable.
