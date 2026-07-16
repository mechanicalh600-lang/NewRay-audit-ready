# Architecture Decision Records (ADR)

> **هر تصمیم مهم معماری، یک رکورد.**
>
> الهام از بازخورد CTO: «به خدا بعد از یک سال یادتان نمی‌آید چرا مثلاً Metadata Kernel ساختید.»

## چرا ADR؟

پس از یک سال توسعه، هیچ‌کس — including خود من — نمی‌تواند به یاد بیاورد چرا یک تصمیم معماری گرفته شد. ADR این دانش را **مستند** می‌کند تا:

1. **جلوگیری از فرسایش:** وقتی کسی می‌خواهد یک تصمیم را برگرداند، ابتدا ADR را بخواند.
2. **آموزش اعضای جدید:** یک توسعه‌دهنده جدید با خواندن ADRها، منطق معماری را درک می‌کند.
3. **پیوستار تصمیمات:** تصمیمات جدید باید با ADRهای قبلی هماهنگ باشند.

## فرمت ADR

هر ADR شامل:
- **Status:** Proposed / Accepted / Deprecated / Superseded
- **Date:** تاریخ تصمیم
- **Context:** چرا این تصمیم نیاز شد؟
- **Decision:** چه تصمیمی گرفتیم؟
- **Consequences:** پیامدهای مثبت و منفی
- **Alternatives:** چه گزینه‌های دیگری بودند و چرا رد شدند؟

## فهرست ADRها

| شماره | عنوان | Status | تاریخ |
|---|---|---|---|
| [ADR-001](./ADR-001-postgresql-vs-sql-server.md) | چرا PostgreSQL به‌جای SQL Server | Accepted | RC0 |
| [ADR-002](./ADR-002-supabase-to-local-postgres.md) | مهاجرت از Supabase به PostgreSQL محلی | Accepted | RC0 |
| [ADR-003](./ADR-003-domain-driven-design.md) | چرا DDD و Aggregate Root | Accepted | RC4 |
| [ADR-004](./ADR-004-state-machine-engine.md) | چرا State Machine مستقل | Accepted | RC4 |
| [ADR-005](./ADR-005-event-bus-delivery-semantics.md) | Delivery Semantic Event Bus: At-Least-Once با Idempotency | Accepted | RC4 |
| [ADR-006](./ADR-006-metadata-kernel.md) | چرا Metadata Kernel (۸ مسئولیت) | Accepted | RC4 |
| [ADR-007](./ADR-007-three-layer-logging.md) | چرا سه لایه Logging جدا | Accepted | RC4 |
| [ADR-008](./ADR-008-strangler-fig-bridge.md) | چرا Bridge Pattern برای migration به DDD | Accepted | RC4 |
| [ADR-009](./ADR-009-test-strategy.md) | استراتژی تست: Unit + Architecture + Coverage | Accepted | RC4 |
| [ADR-010](./ADR-010-complexity-budget.md) | بودجه پیچیدگی: هر قابلیت باید معماری را قوی‌تر کند | Accepted | RC4 |
| [ADR-011](./ADR-011-aggregate-boundary.md) | Aggregate Boundary — Cross-Aggregate via Event Bus | Accepted | RC4 |
| [ADR-012](./ADR-012-multi-tenant-strategy.md) | Multi-Tenant: Schema Ready در RC5، Activation در RC6 | Accepted (revised) | RC4 |
| [ADR-013](./ADR-013-rule-engine-foundation.md) | Rule Engine as Foundation (اولویت RC5) | Accepted | RC4 |
| [ADR-014](./ADR-014-cqrs-strategy.md) | CQRS Strategy — Design Only (آینده‌نگر) | Accepted (Design Only) | RC4 |
| [ADR-015](./ADR-015-domain-event-versioning.md) | Domain Event Versioning — Schema Evolution | Accepted | RC4 |
| [ADR-016](./ADR-016-repository-anti-bloat.md) | Repository Anti-Bloat Policy (حد ۱۵ متد) | Accepted | RC4 |
| [ADR-017](./ADR-017-di-purity-policy.md) | DI Purity — Container فقط Composition Root | Accepted | RC4 |
| [ADR-018](./ADR-018-rule-engine-design.md) | Rule Engine Design — قلب پلتفرم | Accepted (Design) | RC4 P5 |
| [ADR-019](./ADR-019-bounded-context.md) | Bounded Context — ۶ Context جدا | Accepted (Design) | RC4 P5 |
| [ADR-020](./ADR-020-api-versioning.md) | API Versioning — URI Versioning | Accepted | RC4 P5 |
| [ADR-021](./ADR-021-data-migration-strategy.md) | Data Migration Strategy (فرق با Schema Migration) | Accepted | RC4 P5 |
| [ADR-022](./ADR-022-event-replay.md) | Event Replay — Event Store برای Recovery | Accepted (Design) | RC4 P5 |
| [ADR-023](./ADR-023-observability.md) | Observability — Metrics + Tracing + Health | Accepted (Design) | RC4 P5 |
| [ADR-024](./ADR-024-metadata-driven-runtime.md) | Metadata Driven Runtime — Level 3+ | Accepted (Vision) | RC4 P5 |
| [ADR-025](./ADR-025-event-bus-ordering.md) | Event Bus Ordering — Causal + Idempotent | Accepted | RC4 P6 |

## اصل کلی (از CTO)

> «از این به بعد بزرگ‌ترین دشمن رای‌نو باگ نیست. پیچیدگی (Complexity) است.»

هر تصمیم جدید باید بپرسد:
- **آیا این با هسته معماری هماهنگ است؟** → اگر نه، رد شود.
- **آیا این قابلیت، معماری را قوی‌تر می‌کند یا پیچیده‌تر؟** → اگر دومی، رد شود.
- **آیا ADR قبلی وجود دارد که این را محدود کند؟** → اگر بله، اول ADR قبلی را update کن.

## نحوه افزودن ADR جدید

1. شماره بعدی را انتخاب کن (مثلاً ADR-011).
2. از template `ADR-000-template.md` استفاده کن.
3. PR با توضیح تصمیم.
4. بعد از review، Status به Accepted تغییر کند.
5. اگر یک ADR قبلی را نقض می‌کند، Status قبلی به Superseded با reference به ADR جدید.

---

**نکته مهم:** ADR فقط برای **تصمیمات معماری** است، نه برای feature requests. برای feature از `docs/` معمولی استفاده شود.
