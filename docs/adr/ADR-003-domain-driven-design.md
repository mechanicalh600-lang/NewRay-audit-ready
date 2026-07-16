# ADR-003: Domain-Driven Design (DDD) و Aggregate Root

**Status:** Accepted
**Date:** RC4

## Context

در RC3، CTO نقد مهمی کرد: «هنوز هیچ جا صحبتی از Aggregate/Entity/Value Object/Domain Service ندیدم. همه چیز Service محور است. در حالی که CMMS یک سیستم کاملاً Domain Driven است.»

این درست بود. پروژه Service-mono بود — همه منطق در `services/*.ts` پخش شده بود، بدون encapsulation.

## Decision

ساخت لایه `domain/` با DDD کامل:
- `Entity` — دارای identity
- `ValueObject` — immutable، بدون identity
- `AggregateRoot` — ریشه aggregate، حفظ invariantها
- `DomainEvent` — event‌های دامنه
- `Result<T,E>` — جایگزین throw برای خطاهای domain

## Reasons

1. **Encapsulation:** منطق تجاری درون aggregate، نه پخش شده در service‌ها.
2. **Invariant enforcement:** aggregate خودش قوانینش را حفظ می‌کند (مثلاً WO بسته‌شده قابل تغییر نیست).
3. **Testability:** aggregate بدون DB قابل تست است.
4. **Ubiquitous Language:** کد زبان تجاری را بازتاب می‌دهد (WorkOrder.complete()، نه updateWorkOrderStatus('COMPLETED')).

## Implementation

ساخت `domain/shared/` با پایه‌ها و `domain/work-order/` با اولین aggregate واقعی.

`WorkOrderAggregate`:
- ۹ state (DRAFT → SUBMITTED → APPROVED → ASSIGNED → IN_PROGRESS → ON_HOLD → COMPLETED → CLOSED / CANCELLED)
- ۱۰ transition با guards
- invariant: trackingCode غیرتهی، laborHours > 0 برای complete، assigneeId برای assign
- Factory method: `WorkOrderAggregate.create()` و `WorkOrderAggregate.fromSnapshot()`
- domain events: CREATED, SUBMITTED, APPROVED, ..., TRANSITION_REJECTED

## Consequences

### مثبت:
- منطق تجاری متمرکز، قابل تست.
- State Machine داخل aggregate (نه در service).
- Domain events برای audit و integration.

### منفی:
- پیچیدگی اولیه (abstract classes، Result type).
- نیاز به Bridge Pattern برای migration (Strangler Fig).
- تیم باید DDD یاد بگیرد.

## Alternatives Considered

### ادامه Service-mono
- **رد شد چون:** منطق پخش می‌شود، invariant‌ها شکسته می‌شوند، تست سخت می‌شود.

### Anemic Domain Model (فقط data + service)
- **رد شد چون:** aggregate فقط data holder است، منطق در service. این anti-pattern است.

## Future

- Aggregate‌های بعدی: Asset, Failure, PM Plan, Inventory, Purchase.
- هر aggregate با State Machine داخلی.
- Repository interface در domain، پیاده‌سازی در infra.
