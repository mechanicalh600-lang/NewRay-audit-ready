# ADR-017: DI Purity Policy — Container فقط Composition Root

**Status:** Accepted
**Date:** RC4

## Context

CTO گفت:
> «از الان Container را به Business Logic آلوده نکنید. Container فقط Composition Root باشد. هیچ Domain Object نباید Container را بشناسد.»

این کاملاً درست است. اگر Domain به Container وابسته شود، Service Locator anti-pattern رخ می‌دهد — نقض DDD.

## Decision

**قانون Purity: Container فقط در Composition Root (Application Bootstrap) قابل دسترسی است.**

### سطوح مجاز برای Container:

```
┌─────────────────────────────────────────────────┐
│  Composition Root (infra/bootstrap.ts)          │ ← ✅ تنها مکان
│    - App.tsx (در startup)                       │
│    - main entry (index.tsx)                     │
├─────────────────────────────────────────────────┤
│  Services (services/)                            │ ← ⚠️ فقط constructor injection
│    - دریافت وابستگی از parameter                 │
│    - نه مستقیم container.resolve                 │
├─────────────────────────────────────────────────┤
│  Domain (domain/)                                │ ← ❌ ممنوع
│    - نباید container را import کند               │
│    - نباید بداند container وجود دارد             │
├─────────────────────────────────────────────────┤
│  UI (pages/, components/)                        │ ← ⚠️ فقط hooks
│    - از useContainer hook (آینده)                │
│    - نه مستقیم container.resolve                 │
└─────────────────────────────────────────────────┘
```

## Implementation

### الگوی درست: Constructor Injection

```typescript
// services/workOrderService.ts
import { WorkOrderRepository } from '../domain/work-order/WorkOrderRepository';

export class WorkOrderService {
  // وابستگی از constructor دریافت می‌شود
  constructor(
    private workOrderRepo: WorkOrderRepository,
    private assetRepo: AssetRepository,
    private eventBus: EventBus,
  ) {}

  async completeWorkOrder(id: string, actorId: string) {
    const wo = await this.workOrderRepo.findById(id);
    // ...
  }
}

// در Composition Root:
const workOrderService = new WorkOrderService(
  container.resolve(DI_TOKENS.WORK_ORDER_REPOSITORY),
  container.resolve(DI_TOKENS.ASSET_REPOSITORY),
  container.resolve(DI_TOKENS.EVENT_BUS),
);
container.register('workOrderService', () => workOrderService);
```

### الگوی غلط: Service Locator

```typescript
// ❌ ممنوع — Domain به Container وابسته می‌شود
class WorkOrderAggregate {
  complete(actorId: string) {
    // ❌ Aggregate نباید container را بشناسد
    const assetRepo = container.resolve(DI_TOKENS.ASSET_REPOSITORY);
    // ...
  }
}

// ❌ ممنوع — Service مستقیم container را صدا می‌زند
class WorkOrderService {
  completeWorkOrder(id: string) {
    // ❌ باید از constructor دریافت شود
    const repo = container.resolve(DI_TOKENS.WORK_ORDER_REPOSITORY);
    // ...
  }
}
```

## Enforcement

قانون جدید در Architecture Test / Fitness Functions:

```javascript
// DOMAIN_NO_CONTAINER
// domain/ نباید container.ts را import کند
rule('DOMAIN_NO_CONTAINER', 'domain/ نباید به DI Container وابسته باشد', () => {
  const files = walk('domain/');
  for (const file of files) {
    const imports = readImports(file);
    for (const imp of imports) {
      if (imp.includes('/infra/container') || imp.includes('DI_TOKENS')) {
        addViolation(file, imp, 'Domain نباید Container را بشناسد');
      }
    }
  }
});
```

## استثنا (با توجیه)

### UI Hooks (آینده — RC5+)

```typescript
// hooks/useContainer.ts — تنها استثنا
export function useContainer() {
  // React component می‌تواند container را resolve کند
  // ولی نباید در render صدا بزند — در useEffect
}

// pages/WorkOrderList.tsx
const WorkOrderList = () => {
  const workOrderService = useContainer<WorkOrderService>('workOrderService');
  // ...
};
```

این الگو در React متداول است (مثل `useApolloClient`)، ولی باید محدود باشد.

## Consequences

### مثبت:
- Domain کاملاً مستقل از infrastructure.
- تست آسان: mock از constructor.
- جایگزینی ساده: فقط در bootstrap.

### منفی:
- Constructor‌ها ممکن است طولانی شوند (چند وابستگی).
- اگر وابستگی زیاد شد، نشانه SRP violation است.

## Reference to CTO

> «پیشنهاد CTO این بود که Container به Business Logic آلوده نشود. من این را به یک قانون معماری تبدیل کردم: `DOMAIN_NO_CONTAINER` در Fitness Functions. هر تخلف، build را fails می‌کند.»

## References

- Mark Seemann: "Dependency Injection Principles, Practices, and Patterns"
- Constitution اصل ۴ (Business Ruleها در Domain)
- Constitution اصل ۸ (Dependency چرخه‌ای ممنوع)
