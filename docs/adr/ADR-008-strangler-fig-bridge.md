# ADR-008: Strangler Fig Pattern برای migration به DDD

**Status:** Accepted
**Date:** RC4

## Context

پروژه موجود Service-mono بود. می‌خواستیم به DDD مهاجرت کنیم، اما rewrite کامل غیرممکن (۶۳٬۵۰۰ خط کد، ۴۵۲ فایل).

## Decision

استفاده از **Strangler Fig Pattern** — ساخت `services/workOrderDomainBridge.ts` به‌عنوان پل بین کد موجود و Aggregate جدید.

## Reasons

1. **Non-breaking:** کد موجود (`WorkOrders.tsx`, `workflowEngine.ts`) دست‌نخورده باقی می‌ماند.
2. **Migration تدریجی:** هر کامپوننت به‌تدریج از bridge به aggregate مستقیم مهاجرت می‌کند.
3. **Risk-free:** اگر aggregate مشکل داشت، bridge قابل غیرفعال کردن است.
4. **Testable:** bridge خودش تست دارد (۱۷ تست).

## Implementation

```typescript
// services/workOrderDomainBridge.ts

export function executeWorkOrderTransition(input: TransitionInput): Result<TransitionOutput> {
  // ۱. ساخت aggregate از داده DB موجود
  const aggregate = buildWorkOrderAggregateFromDbRow(input.workOrder);

  // ۲. اجرای transition از طریق State Machine
  const result = aggregate[input.action](input.actorId);
  if (!result.ok) return result;

  // ۳. انتشار domain events به Event Bus
  for (const event of aggregate.domainEvents) {
    eventBus.publish(event);
  }

  // ۴. audit و business log
  auditLog.record({ ... });
  businessLog.record({ ... });

  // ۵. برگرداندن نتیجه به فرمت مورد انتظار کد موجود
  return ok({ newStatus: aggregate.status, ... });
}
```

## Migration Path

### مرحله ۱ (RC4 — فعلی):
- Bridge ساخته شد.
- کد موجود دست‌نخورده.
- کامپوننت‌ها می‌توانند اختیاری از bridge استفاده کنند.

### مرحله ۲ (RC5):
- کامپوننت‌های جدید از aggregate مستقیم استفاده می‌کنند.
- bridge فقط برای کامپوننت‌های قدیمی.

### مرحله ۳ (۱.۰):
- همه کامپوننت‌ها از aggregate مستقیم.
- bridge حذف می‌شود.

## Consequences

### مثبت:
- بدون ریسک، migration شروع شد.
- هر کامپوننت با tempo خودش مهاجرت می‌کند.
- اگر aggregate مشکل داشت، rollback آسان.

### منفی:
- مدتی دو مسیر کد وجود دارد (bridge + aggregate).
- نیاز به نگهداری bridge تا migration کامل.

## Alternatives Considered

### Rewrite کامل (Big Bang)
- **رد شد چون:** ریسک بالا، طولانی، بدون value تا پایان.

### فقط Service-mono باقی بماند
- **رد شد چون:** مشکل CTO (بدون DDD) حل نمی‌شود.

## References

- Martin Fowler: "Strangler Fig Application"
