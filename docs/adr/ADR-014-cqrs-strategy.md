# ADR-014: CQRS Strategy — فکر کردن به آینده، نه پیاده‌سازی زودرس

**Status:** Accepted (Design Only — پیاده‌سازی در RC7+)
**Date:** RC4

## Context

CTO گفت:
> «الان وقت فکر کردن به CQRS است. فرم‌ها، گزارش‌ها، داشبوردها، گردش کار — همه دارند از هم جدا می‌شوند. ممکن است بعدها Read Model و Write Model کاملاً از هم جدا شوند.»

موافقم که **فکر کردن** به آن مهم است. ولی **پیاده‌سازی** آن زودرس، نقض Complexity Budget است.

## Decision

**CQRS در این فاز پیاده نمی‌شود، ولی Architecture برای آن آماده است.**

### آماده‌سازی (بدون پیاده‌سازی)

#### ۱. جداسازی Command و Query در Repository Interface

```typescript
// domain/work-order/WorkOrderRepository.ts (موجود)
interface WorkOrderRepository extends Repository<WorkOrderAggregate> {
  findById(id): Promise<Result<WorkOrderAggregate>>;       // Query
  save(aggregate): Promise<Result<...>>;                   // Command
  findByTrackingCode(trackingCode): Promise<Result<...>>;  // Query
  search(filters, page): Promise<Result<...>>;             // Query
  countActiveForAsset(assetId): Promise<number>;           // Query
  softDelete(id, actorId): Promise<Result<void>>;          // Command
}
```

این interface در آینده به دو interface تقسیم می‌شود:
```typescript
interface WorkOrderQueryService {
  findById(id): Promise<...>;
  findByTrackingCode(trackingCode): Promise<...>;
  search(filters, page): Promise<...>;
  countActiveForAsset(assetId): Promise<number>;
}

interface WorkOrderCommandRepository {
  save(aggregate): Promise<...>;
  softDelete(id, actorId): Promise<...>;
}
```

#### ۲. Read Model Amenable Schema

جداول report_views و materialized views در DB آماده‌اند (`dashboard_mv` در migrations). این **read model** است.

#### ۳. Event Bus برای Read Model Projection

وقتی CQRS فعال شود:
```
WorkOrder.save()
  → Event Bus publishes WorkOrderCompleted
    → ReadModelProjector listens
      → UPDATE work_order_summary SET ... WHERE ...
```

این الگو در `infra/event-handlers/` آماده است.

## When to Activate CQRS?

### نشانه‌های نیاز به CQRS:
1. **Read latency بالا:** گزارش‌ها کند می‌شوند چون schema نوشتن برای خواندن بهینه نیست.
2. **Scale mismatch:** نوشتن کم، خواندن زیاد (مثلاً داشبورد).
3. **Different models:** فرم ورود WorkOrder با فرم نمایش WorkOrder فرق دارد.

### فعلاً (RC4-RC6): نشانه‌ای نیست
- volume پایین است (یک کارخانه).
- read latency قابل قبول است.
- form ورود و نمایش مشابه‌اند.

### زمان مناسب: RC7+ (اگر نشانه‌ها ظاهر شوند)

## Why Not Now?

1. **Complexity Budget:** CQRS پیچیدگی زیادی اضافه می‌کند (eventual consistency، projection، sync).
2. **YAGNI:** فعلاً نیاز نیست.
3. **Single Source of Truth:** با Aggregate + Repository، source of truth واضح است. CQRS این را پیچیده می‌کند.

## Migration Path (اگر روزی نیاز شد)

### مرحله ۱: Read Model جدا
- ساخت `work_order_read_model` table
- Projector از Event Bus تغذیه می‌کند

### مرحله ۲: Query Service جدا
- `WorkOrderQueryService` به read model متصل
- `WorkOrderCommandRepository` به aggregate متصل

### مرحله ۳: Separate Databases (در صورت نیاز)
- Write DB: PostgreSQL
- Read DB: Elasticsearch یا Materialized Views

## Consequences

### مثبت (الان):
- Architecture آماده، بدون پیچیدگی.
- اگر نیاز شد، migration تدریجی ممکن.

### منفی:
- یک interface بزرگ (Command + Query در یک Repository).
- ولی این نقطه شروع قابل قبول است.

## References

- Greg Young: "CQRS Documents"
- Martin Fowler: "CQRS"
- Constitution اصل ۷ (Complexity Budget)
