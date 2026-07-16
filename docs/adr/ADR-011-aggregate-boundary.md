# ADR-011: Aggregate Boundary — Cross-Aggregate Communication

**Status:** Accepted
**Date:** RC4 (پاسخ به نقد سوم CTO)

## Context

CTO پرسید: «اگر WorkOrder قرار است Asset را تغییر دهد، چه اتفاقی می‌افتد؟ آیا Aggregate دیگر را مستقیماً تغییر می‌دهد، یا Domain Event منتشر می‌کند؟ این خیلی مهم است.»

این سؤال **قلب DDD** است. بدون پاسخ روشن، aggregate‌ها به هم می‌چسبند و پروژه فرسایش پیدا می‌کند.

## Decision

**اصل ۲ Constitution:** هیچ Aggregate مستقیماً Aggregate دیگر را تغییر نمی‌دهد.

### الگوی مجاز: **Event-Driven Communication**

```
WorkOrderAggregate.complete()
  ↓ (در transaction خودش)
  raise WorkOrderCompleted { workOrderId, assetId, laborHours }
  ↓ (ذخیره در event store)
  ↓ (انتشار به Event Bus)
  ↓
AssetMaintenanceCompletedHandler (در infra، نه در domain)
  ↓ (در transaction جدا)
  asset.markMaintenanceDone(actorId: 'system')
```

### الگوی ممنوع: **Direct Cross-Aggregate Call**

```typescript
// ❌ این ممنوع است
class WorkOrderAggregate {
  complete(actorId: string, assetRepo: AssetRepository) {
    // ❌ WorkOrder نباید Asset را مستقیم تغییر دهد
    const asset = await assetRepo.findById(this.assetId);
    asset.markMaintenanceDone();
    await assetRepo.save(asset);
    this._status = 'COMPLETED';
  }
}
```

## Reasons

### ۱. Transaction Boundary
هر aggregate در transaction خودش ذخیره می‌شود. اگر WorkOrder و Asset در یک transaction باشند:
- Lock طولانی‌تر
- احتمال deadlock
- scalability پایین‌تر

### ۲. Coupling
اگر WorkOrder به AssetRepository وابسته باشد:
- تغییر Asset، WorkOrder را می‌شکند
- تست WorkOrder نیازمند Asset است
- در آینده نمی‌توان آن‌ها را در سرویس‌های جدا گذاشت

### ۳. eventual consistency
در عمل، eventual consistency کافی است. وقتی WorkOrder کامل می‌شود، Asset می‌تواند چند ثانیه بعد به‌روز شود. این برای CMMS قابل قبول است.

### ۴. Auditability
Event `WorkOrderCompleted` در `domain_events` table ذخیره می‌شود. اگر Asset به‌روز نشد، می‌توانیم event را replay کنیم.

## Implementation

### ۱. Event در Domain
```typescript
// domain/work-order/events/index.ts
export const WORK_ORDER_EVENT_TYPES = {
  // ...
  COMPLETED: 'work_order.completed',
  // ...
} as const;

// WorkOrderAggregate.complete()
complete(actorId: string): Result<void> {
  // ... transition ...
  this.raise(workOrderEvent(WORK_ORDER_EVENT_TYPES.COMPLETED, this.id, actorId, {
    workOrderId: this.id,
    assetId: this._assetId,
    laborHours: this._laborHours,
    trackingCode: this._trackingCode,
  }));
  return ok(undefined);
}
```

### ۲. Handler در Infrastructure (نه Domain)
```typescript
// infra/event-handlers/asset-maintenance-handler.ts
import { eventBus } from '../../lib/event-bus';
import { AssetRepository } from '../repositories/asset-repository';
import { WORK_ORDER_EVENT_TYPES } from '../../domain/work-order/events';

export function registerAssetMaintenanceHandler(assetRepo: AssetRepository) {
  eventBus.subscribe(WORK_ORDER_EVENT_TYPES.COMPLETED, async (event) => {
    if (!event.payload.assetId) return;

    const result = await assetRepo.findById(String(event.payload.assetId));
    if (!result.ok) {
      console.warn(`[AssetHandler] Asset ${event.payload.assetId} not found`);
      return;
    }

    const asset = result.value;
    const markResult = asset.markMaintenanceDone('system');
    if (!markResult.ok) {
      console.warn(`[AssetHandler] Cannot mark asset: ${markResult.error.message}`);
      return;
    }

    await assetRepo.save(asset);
  });
}
```

### ۳. Registration در Application Bootstrap
```typescript
// در App.tsx یا bootstrap
import { registerAssetMaintenanceHandler } from './infra/event-handlers/asset-maintenance-handler';
import { AssetRepository } from './infra/repositories/asset-repository';

const assetRepo = new AssetRepository();
registerAssetMaintenanceHandler(assetRepo);
```

## Exception: Unit of Work (نادر)

اگر واقعاً نیاز به atomic بودن دو aggregate بود (مثلاً انتقال موجودی بین دو انبار):
1. از `UnitOfWork` interface در `domain/shared/Repository.ts` استفاده شود.
2. در ADR جداگانه توجیه شود.
3. در عمل، برای CMMS این موارد نادرند.

## Architecture Test Enforcement

قانون جدید در `scripts/architecture-test.mjs`:

```javascript
// AGGREGATE_NO_CROSS_REFERENCE
// domain/work-order/ نباید domain/asset/ را import کند
// domain/asset/ نباید domain/work-order/ را import کند
```

## Consequences

### مثبت:
- aggregate‌ها مستقل.
- تست هر یک بدون دیگری.
- در آینده قابل microservices شدن.
- audit کامل از همه cross-aggregate effects.

### منفی:
- eventual consistency (نه immediate).
- handler‌ها در infra باید نوشته شوند (boilerplate).
- debug سخت‌تر (event flow).

## Migration

کد موجود (که مستقیم aggregate‌ها را صدا می‌زد) به‌تدریج از طریق Bridge Pattern (ADR-008) مهاجرت می‌کند.

## References

- Vaughn Vernon: "Effective Aggregate Design"
- Eric Evans: "Domain-Driven Design"
- Constitution اصل ۲
