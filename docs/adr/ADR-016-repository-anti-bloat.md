# ADR-016: Repository Anti-Bloat Policy

**Status:** Accepted
**Date:** RC4

## Context

CTO هشدار داد:
> «Repositoryها نباید Fat شوند. من اگر Repository به سمت ۵۰ متد برود، دوباره Design Review برگزار می‌کنم.»

این درست است. Repository که Fat شود، به یک god object تبدیل می‌شود — نقض Single Responsibility.

## Decision

**هر Repository نباید بیشتر از ۱۵ متد public داشته باشد.**

### حد مجاز:

| نوع متد | حد |
|---|---|
| متدهای CRUD (findById, save, delete) | ۳ |
| متدهای Query (findByX, search, count) | ۸ |
| متدهای Command (softDelete, archive, restore) | ۴ |
| **مجموع** | **۱۵** |

### اگر از ۱۵ گذشت:
1. **Design Review** الزامی
2. یا: split به دو repository (مثلاً `WorkOrderQueryRepository` + `WorkOrderCommandRepository` — این CQRS light است)
3. یا: انتقال query به Domain Service یا Specification Pattern

## Implementation

### قوانین در Fitness Functions:

```javascript
// scripts/fitness-functions.mjs
{
  name: 'REPOSITORY_SIZE',
  description: 'هر Repository نباید بیشتر از ۱۵ متد public داشته باشد',
  threshold: 15,
  check: (file) => {
    // شمارش متدهای public در interface
    const content = readFileSync(file, 'utf-8');
    const publicMethods = content.match(/^\s+[a-zA-Z]+\s*\(/gm) || [];
    return publicMethods.length;
  },
  // warning در ۱۲، fail در ۱۶
}
```

### الگوی درست (کم متد):

```typescript
// خوب — ۸ متد
export interface WorkOrderRepository extends Repository<WorkOrderAggregate> {
  findById(id): Promise<Result<WorkOrderAggregate>>;
  save(aggregate): Promise<Result<{ version: number }>>;
  findByTrackingCode(trackingCode): Promise<Result<WorkOrderAggregate>>;
  search(filters, page, pageSize): Promise<Result<WorkOrderListResult>>;
  countActiveForAsset(assetId): Promise<number>;
  softDelete(id, actorId): Promise<Result<void>>;
}
```

### الگوی غلط (خطر Fat):

```typescript
// ❌ بد — ۲۰+ متد
export interface WorkOrderRepository extends Repository<WorkOrderAggregate> {
  findById(id): Promise<...>;
  findByTrackingCode(code): Promise<...>;
  findByAssetId(assetId): Promise<...>;       // → این باید در search باشد
  findByAssignee(assigneeId): Promise<...>;   // → این باید در search باشد
  findByInitiator(initiatorId): Promise<...>; // → این باید در search باشد
  findByStatus(status): Promise<...>;          // → این باید در search باشد
  findByPriority(priority): Promise<...>;      // → این باید در search باشد
  findByDateRange(from, to): Promise<...>;     // → این باید در search باشد
  findByCategory(category): Promise<...>;      // → این باید در search باشد
  findByLocation(location): Promise<...>;      // → این باید در search باشد
  findByDepartment(dept): Promise<...>;        // → این باید در search باشد
  // ...
}
```

### راه‌حل: Specification Pattern (آینده)

اگر query‌های پیچیده زیاد شدند، به‌جای افزودن متد، Specification Pattern:

```typescript
// آینده — RC5+
interface Specification<T> {
  isSatisfiedBy(entity: T): boolean;
  toQuery(): Record<string, unknown>;
}

class WorkOrderWithHighPriority implements Specification<WorkOrderAggregate> {
  // ...
}

// در repository
repository.findBySpecification(new WorkOrderWithHighPriority());
```

## Consequences

### مثبت:
- Repository‌ها small و focused می‌مانند.
- واحد تغییر آسان‌تر است.
- تست کمتر (هر متد یک تست نیاز دارد).

### منفی:
- ممکن است لازم باشد query‌های پیچیده را در Domain Service بگذاریم.
- Specification Pattern نیاز به یادگیری دارد.

## Monitoring

- Fitness Function `REPOSITORY_SIZE` به‌صورت warning در ۱۲ متد، fail در ۱۶ متد.
- اگر warning داد، Design Review.

## References

- Eric Evans: "Repositories should be simple collection-like interfaces"
- Constitution اصل ۹ (هر ماژول باید Architecture Test داشته باشد)
- Fitness Functions (این فاز)
