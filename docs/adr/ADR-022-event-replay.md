# ADR-022: Event Replay — Event Store برای Recovery

**Status:** Accepted (Design — پیاده‌سازی در RC5)
**Date:** RC4 Phase 5

## Context

CTO پرسید:
> «آیا Event Replay دارید؟ اگر فردا Notification Service خراب شد، آیا می‌تواند Eventهای دیروز را دوباره بخواند؟ اگر پاسخ منفی است، Event Bus هنوز کامل نشده است.»

## Decision

**اضافه کردن Event Replay capability به Event Store.**

### قابلیت‌ها:
1. **Event Store** — همه Domain Events در `domain_events` table ذخیره می‌شوند (قبلاً در RC4 اضافه شد).
2. **Replay API** — یک consumer می‌تواند event‌های گذشته را دوباره بخواند.
3. **Replay from timestamp** — مثلاً «event‌های ۲۴ ساعت اخیر».
4. **Replay from offset** — برای pagination.
5. **Filter by event type** — فقط `work_order.completed`.
6. **Idempotent consumers** — اگر consumer قبلاً پردازش کرده، skip کند.

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│  Event Store (domain_events table)                          │
│  - Append-only                                              │
│  - event_id (unique, idempotency)                           │
│  - event_type, aggregate_id, payload                        │
│  - consumed_by[] (tracking)                                 │
└──────┬──────────────────────────────────────────────────────┘
       │
       ↓
┌─────────────────────────────────────────────────────────────┐
│  Event Bus (publishes new events in real-time)              │
└──────┬──────────────────────────────────────────────────────┘
       │
       ↓
┌─────────────────────────────────────────────────────────────┐
│  Consumer (e.g., Notification Service)                      │
│  - Live: subscribe to Event Bus                              │
│  - Replay: query Event Store for past events                │
└─────────────────────────────────────────────────────────────┘
```

## Replay API

### Query Parameters:
```typescript
interface ReplayQuery {
  eventType?: string;          // filter by type
  aggregateId?: string;        // filter by aggregate
  fromTimestamp?: string;      // ISO datetime
  toTimestamp?: string;
  fromEventId?: string;        // for pagination
  limit?: number;              // default 100, max 1000
  consumerId: string;          // for tracking
}
```

### Response:
```typescript
interface ReplayResult {
  events: DomainEvent[];
  nextCursor?: string;  // for pagination
  totalMatched: number;
}
```

### مثال:
```bash
# Replay همه work_order.completed از ۲۴ ساعت پیش
GET /api/v1/events/replay?eventType=work_order.completed&fromTimestamp=2024-01-01T00:00:00Z&consumerId=notification-service
```

## Consumer Checkpoint

هر consumer باید checkpoint نگه دارد — تا بداند کجا تا کرده:

```sql
CREATE TABLE event_consumer_checkpoints (
  consumer_id TEXT PRIMARY KEY,
  last_processed_event_id TEXT,
  last_processed_at TIMESTAMPTZ,
  total_processed BIGINT DEFAULT 0,
  total_skipped BIGINT DEFAULT 0  -- idempotency skips
);
```

### الگوی Consumer با Replay:

```typescript
class NotificationConsumer {
  private consumerId = 'notification-service';
  
  async start() {
    // ۱. Live subscription
    eventBus.subscribe('work_order.completed', (event) => this.process(event));
    
    // ۲. Replay از آخرین checkpoint
    const checkpoint = await this.getCheckpoint();
    if (checkpoint) {
      await this.replayFrom(checkpoint.last_processed_event_id);
    }
  }
  
  private async replayFrom(fromEventId: string) {
    let cursor = fromEventId;
    while (true) {
      const result = await eventStore.query({
        eventType: 'work_order.completed',
        fromEventId: cursor,
        limit: 100,
        consumerId: this.consumerId,
      });
      
      if (result.events.length === 0) break;
      
      for (const event of result.events) {
        await this.process(event);
        cursor = event.eventId;
      }
    }
  }
  
  private async process(event: DomainEvent) {
    // Idempotency check
    if (await this.alreadyProcessed(event.eventId)) {
      await this.updateCheckpoint(event.eventId, true); // skipped
      return;
    }
    
    // پردازش واقعی
    await this.sendNotification(event);
    
    // ثبت checkpoint
    await this.updateCheckpoint(event.eventId, false);
  }
}
```

## Use Cases

### ۱. Consumer Downtime Recovery
Notification Service ۲ ساعت خاموش بود. وقتی برگشت:
1. Checkpoint را می‌خواند.
2. Event‌های از آخرین checkpoint تا الان را replay می‌کند.
3. Idempotency تضمین می‌کند که duplicate‌ها skip شوند.

### ۲. New Consumer Onboarding
یک consumer جدید (مثلاً Analytics Service) اضافه شد:
1. Checkpoint خالی است.
2. Replay همه event‌های از ابتدا (یا از تاریخ مشخص).
3. State خودش را build می‌کند.

### ۳. Bug Fix Replay
Consumer یک bug داشت که باعث شد بعضی event‌ها اشتباه پردازش شوند:
1. Bug را اصلاح کن.
2. Checkpoint را به قبل از bug برگردان.
3. Replay از آن نقطه.

### ۴. Audit & Debugging
برای فهمیدن چه اتفاقی افتاد:
```bash
GET /api/v1/events/replay?aggregateId=wo-123&consumerId=audit-tool
```
همه event‌های یک aggregate را می‌بیند.

## Implementation

### مرحله ۱ (RC5-Q1): Event Store Query API
- `infra/event-store/event-store.ts` با `query()` method.
- Endpoint: `GET /api/v1/events/replay`.

### مرحله ۲ (RC5-Q2): Consumer Checkpoint
- جدول `event_consumer_checkpoints`.
- Helper برای consumer‌ها.

### مرحله ۳ (RC6): Replay UI
- Admin UI برای trigger replay.
- Replay status dashboard.

## Consequences

### مثبت:
- Consumer downtime بدون data loss.
- New consumer می‌تواند state را rebuild کند.
- Audit کامل از همه events.
- Bug recovery ممکن.

### منفی:
- Volume: جدول `domain_events` بزرگ می‌شود.
- نیاز به retention policy (مثلاً ۹۰ روز).
- Consumer‌ها باید idempotent باشند.

## Retention Policy

```sql
-- پاک کردن event‌های قدیمی‌تر از ۹۰ روز
DELETE FROM domain_events 
WHERE occurred_at < NOW() - INTERVAL '90 days'
AND published_at IS NOT NULL;  -- فقط published ها
```

- اسکریپت cron روزانه.
- قبل از purge، archive به cold storage (اختیاری).

## Tool Independence (اصل ۱۱)

این طراحی مبتنی بر:
- **Kafka** Consumer Offset/Replay pattern
- **Event Sourcing** (Greg Young)
- **Martin Fowler** "Event Sourcing"

طراحی مستقل از ابزار است.

## References

- Constitution اصل ۱۰ (قابلیت حذف — events قابل purge)
- ADR-005 (Event Bus Delivery Semantics — At-Least-Once)
- ADR-015 (Domain Event Versioning — replay با upcasters)
- Greg Young: "Event Sourcing"
