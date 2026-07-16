# ADR-025: Event Bus Ordering — Causal Ordering نه Timestamp

**Status:** Accepted
**Date:** RC4 Phase 6

## Context

CTO پرسید:
> «Ordering چیست؟ اگر این دو Event برسند: WorkOrderStarted، WorkOrderClosed — و به هر دلیل Closed زودتر پردازش شود... چه اتفاقی می‌افتد؟ از الان درباره Ordering و Idempotency با هم فکر کنید.»

## Decision

**Causal Ordering (نه Global Timestamp Ordering).**

### یعنی:
1. **Events از یک Aggregate** به ترتیب انتشار پردازش می‌شوند.
2. **Events از Aggregate‌های مختلف** ممکن است بی‌ترتیب باشند — و این **اشکالی ندارد**.
3. **Consumers باید idempotent باشند** — اگر بی‌ترتیب رسید، نتیجه یکسان باشد.

## چرا نه Global Ordering?

Global Ordering (مثل Kafka با `partition_key` و `max.in.flight=1`) پیچیده است:
- نیاز به consensus (Zookeeper/Raft)
- bottleneck در throughput
- برای CMMS overkill

## Implementation

### ۱. Per-Aggregate Ordering
هر aggregate یک sequence number دارد:

```typescript
interface DomainEvent {
  // ...
  aggregateId: string;
  aggregateVersion: number;  // ← جدید: نسخه aggregate هنگام انتشار
}
```

### ۲. Consumer Buffer (در آینده)
Consumer می‌تواند event‌های یک aggregate را buffer کند تا به ترتیب پردازش شوند:

```typescript
class OrderedConsumer {
  private buffer: Map<string, DomainEvent[]> = new Map();
  
  async handle(event: DomainEvent) {
    const events = this.buffer.get(event.aggregateId) || [];
    events.push(event);
    
    // پردازش به ترتیب version
    events.sort((a, b) => a.aggregateVersion - b.aggregateVersion);
    
    while (events.length > 0 && events[0].aggregateVersion === this.lastProcessedVersion + 1) {
      await this.process(events.shift()!);
      this.lastProcessedVersion++;
    }
    
    this.buffer.set(event.aggregateId, events);
  }
}
```

### ۳. Idempotency (مهم‌تر از Ordering)
هر consumer باید idempotent باشد:

```typescript
// ❌ بد — به ترتیب وابسته است
class AssetHandler {
  async handle(event) {
    if (event.type === 'started') asset.status = 'IN_MAINTENANCE';
    if (event.type === 'completed') asset.status = 'ACTIVE';
  }
}

// ✅ خوب — idempotent
class AssetHandler {
  async handle(event) {
    if (event.type === 'started') {
      if (asset.status === 'ACTIVE') asset.startMaintenance(); // فقط اگر ACTIVE
    }
    if (event.type === 'completed') {
      if (asset.status === 'IN_MAINTENANCE') asset.finishMaintenance(); // فقط اگر IN_MAINTENANCE
    }
  }
}
```

## سناریوی CTO

```
WorkOrderStarted  (aggregateVersion=3)
WorkOrderCompleted (aggregateVersion=4)
```

اگر Completed زودتر برسد:

### با Idempotent Consumer (الان):
1. `Completed` می‌رسد. Asset در ACTIVE است. Handler می‌بیند asset در IN_MAINTENANCE نیست → skip.
2. `Started` می‌رسد. Asset در ACTIVE است. Handler می‌بیند باید به IN_MAINTENANCE برود → اجرا.
3. **نتیجه:** Asset در IN_MAINTENANCE می‌ماند — اشتباه!

### مشکل! راه‌حل:
این سناریو نشان می‌دهد که idempotency به‌تنهایی کافی نیست. نیاز به **state-aware** handling داریم:

```typescript
// ✅ صحیح — state-aware
class AssetHandler {
  async handle(event) {
    if (event.type === 'completed') {
      // اگر Started هنوز پردازش نشده، صبر کن
      if (asset.lastWorkOrderVersion < event.aggregateVersion - 1) {
        // buffer کن، بعد پردازش
        return this.buffer(event);
      }
      asset.finishMaintenance();
    }
  }
}
```

## Conclusion

| رویکرد | پیچیدگی | مناسب برای |
|---|---|---|
| **Global Ordering** | بالا | Financial systems |
| **Causal + Idempotent** (الان) | متوسط | CMMS ✅ |
| **No Ordering** | پایین | Logging only |

## Consequences

### مثبت:
- ساده‌تر از Global Ordering.
- Throughput بالا.
- Kafka-compatible (در آینده).

### منفی:
- Consumer‌ها باید state-aware باشند.
- برخی edge cases نیاز به buffer دارند.

## Tool Independence

این طراحی مبتنی بر:
- **Kafka** partition ordering (per-key ordering)
- **Martin Fowler** "What do you mean by Event-Driven?"
- **Confluent** "Events, Streams, and Processing"

## References

- ADR-005 (At-Least-Once with Idempotency)
- ADR-015 (Domain Event Versioning)
- ADR-022 (Event Replay)
- Constitution اصل ۲ (Aggregate Boundary)
