# ADR-005: Event Bus Delivery Semantics

**Status:** Accepted
**Date:** 2024-RC4
**Decision Maker:** Architecture Team

## Context

CTO پرسید: «Exactly Once / At-Least-Once / At-Most-Once کدام را پیاده کرده‌اید؟ این در Event Bus خیلی مهم است.»

این سؤال اساسی است چون هر سه مدل trade-off متفاوتی دارند:

| مدل | تضمین | پیچیدگی | کاربرد |
|---|---|---|---|
| **At-Most-Once** | event ممکن است گم شود | ساده | telemetry، logs |
| **At-Least-Once** | event حداقل یک‌بار می‌رسد، ممکن است تکرار شود | متوسط | اکثر domain events |
| **Exactly-Once** | event دقیقاً یک‌بار می‌رسد | بسیار پیچیده | financial transactions |

## Decision

ما **At-Least-Once with Idempotency Keys** را انتخاب کردیم.

### چرا نه At-Most-Once؟
چون domain events (مثل `WorkOrderCompleted`) نباید گم شوند. اگر گم شوند، notification نمی‌رسد، KPI به‌روز نمی‌شود، و audit ناقص می‌ماند.

### چرا نه Exactly-Once؟
Exactly-Once در distributed systems یک توهم است (مگر با consensus protocols مثل Paxos/Raft که overhead شدیدی دارند). حتی Kafka با transactions هم در عمل At-Least-Once با idempotency ارائه می‌دهد. ما هم همین رویکرد را گرفتیم.

### چرا At-Least-Once with Idempotency؟
1. **سادگی پیاده‌سازی:** نیازی به distributed lock یا two-phase commit ندارد.
2. **قابل اعتماد:** event حداقل یک‌بار می‌رسد — چیزی گم نمی‌شود.
3. **idempotent consumers:** هر consumer با `eventId` می‌تواند تشخیص دهد آیا این event را قبلاً پردازش کرده یا نه. اگر بله، skip می‌کند.

## Implementation Details

### 1. Event ID (Idempotency Key)

هر Domain Event یک `eventId` یکتا دارد (`domain/shared/DomainEvent.ts`):

```typescript
export interface DomainEvent {
  readonly eventId: string;  // یکتا، برای idempotency
  readonly eventType: string;
  readonly aggregateId: string;
  readonly occurredAt: string;
  readonly payload: Readonly<Record<string, unknown>>;
}
```

این ID به‌صورت `evt-{timestamp}-{counter}-{random}` تولید می‌شود.

### 2. Persistent Backend (Append-Only)

`lib/event-bus/EventBusBackend.ts` → `PersistentBackend`:

```sql
CREATE TABLE domain_events (
  event_id TEXT NOT NULL UNIQUE,  -- idempotency key
  event_type TEXT NOT NULL,
  consumed_by TEXT[] NOT NULL DEFAULT '{}'  -- کدام consumer‌ها خوانده‌اند
);
```

اگر همان event_id دوباره نوشته شود، PostgreSQL UNIQUE constraint آن را رد می‌کند → **event تکراری ذخیره نمی‌شود**.

### 3. Consumer Idempotency

هر consumer باید قبل از پردازش، چک کند:

```typescript
eventBus.subscribe('work_order.completed', async (event) => {
  if (await isAlreadyProcessed(event.eventId)) return;  // idempotency check
  await processWorkOrderCompletion(event);
  await markAsProcessed(event.eventId, 'notification-consumer');
});
```

### 4. Retry Policy

اگر یک consumer fail شود:
- event در صف باقی می‌ماند (چون `consumed_by` آپدیت نشد)
- در اجرای بعدی poll، دوباره pick می‌شود
- اگر idempotent باشد، مشکلی نیست اگر چندبار پردازش شود

## Consequences

### مثبت:
- **سادگی:** نیاز به distributed consensus نیست.
- **قابل اعتماد:** event گم نمی‌شود.
- **idempotent:** consumer‌ها می‌توانند چندبار پردازش کنند بدون side-effect.
- **قابل audit:** همه event‌ها در `domain_events` table هستند.

### منفی:
- **Consumer‌ها باید idempotent باشند:** این مسئولیت developer است.
- **احتمال duplicate processing:** اگر consumer بین پردازش و mark-as-processed کرش کند.
- **نیاز به cleanup:** جدول `domain_events` بزرگ می‌شود — نیاز به retention policy (۹۰ روز).

## Migration Path to Exactly-Once (آینده)

اگر روزی واقعاً به Exactly-Once نیاز داشتیم:
1. Kafka با idempotent producer + transactions.
2. یا Outbox Pattern با transactional consistency.

اما برای CMMS، At-Least-Once با idempotency کافی است.

## References

- Martin Kleppmann: "You Cannot Have Exactly-Once Message Delivery"
- Kafka Idempotent Producer documentation
- Microservices.io: Outbox Pattern
