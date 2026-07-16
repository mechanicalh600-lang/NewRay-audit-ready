# ADR-015: Domain Event Versioning — Schema Evolution

**Status:** Accepted
**Date:** RC4

## Context

CTO پرسید:
> «آیا Event‌ها Version دارند؟ مثلاً WorkOrderCompleted v1 → WorkOrderCompleted v2. اگر روزی Payload تغییر کند چه؟ من از همین الان برای Domain Event Versioning برنامه می‌ریزم.»

این سؤال حیاتی است. در Event-Driven Systems، وقتی event payload تغییر می‌کند:
- Consumer‌های قدیمی با payload جدید کار نمی‌کنند.
- Event store (domain_events table) شامل event‌های با schema‌های متفاوت می‌شود.
- Replay event‌ها برای rebuild state، شکست می‌خورد.

## Decision

**هر Domain Event یک `eventVersion` دارد (SemVer).**

```typescript
export interface DomainEvent {
  readonly eventId: string;
  readonly eventType: string;       // 'work_order.completed'
  readonly eventVersion: string;   // '1.0.0' ← جدید
  readonly aggregateId: string;
  readonly aggregateType: string;
  readonly occurredAt: string;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly actorId?: string;
}
```

### قوانین Versioning (مبتنی بر SemVer)

| نوع تغییر | Version Bump | مثال |
|---|---|---|
| **Breaking** (حذف/تغییر نام فیلد) | MAJOR (1.0.0 → 2.0.0) | حذف `laborHours` از payload |
| **Additive** (فیلد جدید اختیاری) | MINOR (1.0.0 → 1.1.0) | افزودن `assetTag` به payload |
| **Bug fix** (تغییر نوع داده) | PATCH (1.0.0 → 1.0.1) | اصلاح `laborHours` از string به number |

## Implementation

### ۱. Event Factory با Version

```typescript
// domain/work-order/events/index.ts
export const WORK_ORDER_EVENT_TYPES = {
  CREATED: 'work_order.created',
  COMPLETED: 'work_order.completed',
  // ...
} as const;

// نسخه فعلی schema هر event type
export const WORK_ORDER_EVENT_VERSIONS = {
  'work_order.created': '1.0.0',
  'work_order.submitted': '1.0.0',
  'work_order.approved': '1.0.0',
  'work_order.rejected': '1.0.0',
  'work_order.assigned': '1.0.0',
  'work_order.started': '1.0.0',
  'work_order.held': '1.0.0',
  'work_order.resumed': '1.0.0',
  'work_order.completed': '1.0.0',
  'work_order.closed': '1.0.0',
  'work_order.cancelled': '1.0.0',
  'work_order.transition_rejected': '1.0.0',
} as const;

export function workOrderEvent(
  eventType: string,
  workOrderId: string,
  actorId: string | undefined,
  payload: Record<string, unknown>
): DomainEvent {
  return createDomainEvent({
    eventType,
    eventVersion: WORK_ORDER_EVENT_VERSIONS[eventType as keyof typeof WORK_ORDER_EVENT_VERSIONS] || '1.0.0',
    aggregateId: workOrderId,
    aggregateType: 'WorkOrder',
    actorId,
    payload,
  });
}
```

### ۲. به‌روزرسانی DomainEvent Interface

```typescript
// domain/shared/DomainEvent.ts
export interface DomainEvent {
  readonly eventId: string;
  readonly eventType: string;
  readonly eventVersion: string;   // ← جدید
  readonly aggregateId: string;
  readonly aggregateType: string;
  readonly occurredAt: string;
  readonly actorId?: string;
  readonly payload: Readonly<Record<string, unknown>>;
}
```

### ۳. DB Schema (domain_events table)

```sql
ALTER TABLE domain_events ADD COLUMN event_version TEXT NOT NULL DEFAULT '1.0.0';
CREATE INDEX idx_domain_events_version ON domain_events (event_type, event_version);
```

### ۴. Consumer با Version Awareness

```typescript
// هر consumer باید نسخه‌ای که پشتیبانی می‌کند را declare کند
eventBus.subscribe('work_order.completed', {
  supportedVersions: ['1.0.0', '1.1.0'],  // تا 1.x پشتیبانی می‌کند
  handler: async (event) => {
    if (!isVersionSupported(event.eventVersion, ['1.0.0', '1.1.0'])) {
      console.warn(`Unsupported event version: ${event.eventVersion}`);
      return;
    }
    // پردازش
  },
});
```

### ۵. Upcaster Pattern (برای event‌های قدیمی)

وقتی MAJOR bump رخ داد (مثلاً 1.x → 2.0.0)، event‌های قدیمی در event store باید به نسخه جدید تبدیل شوند:

```typescript
// infra/event-bus/upcasters.ts
const upcasters: Record<string, (payload: any) => any> = {
  // مثلاً: تبدیل v1 به v2
  'work_order.completed:1.0.0→2.0.0': (v1Payload) => ({
    ...v1Payload,
    // در v2، laborHours به laborMinutes تبدیل شد
    laborMinutes: (v1Payload.laborHours || 0) * 60,
    laborHours: undefined,
  }),
};

export function upcastEvent(event: DomainEvent): DomainEvent {
  // اگر نسخه قدیمی بود، upcast کن
  // ...
  return event;
}
```

## Migration Path

### مرحله ۱ (RC4 — فعلی):
- اضافه شدن `eventVersion` به interface (همیشه '1.0.0')
- DB schema آماده
- Consumer‌ها version را لاگ می‌کنند ولی هنوز upgrade نمی‌کنند

### مرحله ۲ (RC5):
- اولین MINOR bump (مثلاً افزودن `assetTag` به `work_order.completed`)
- Consumer‌ها باید additive changes را تحمل کنند (فیلد جدید = optional)

### مرحله ۳ (RC6+):
- اولین MAJOR bump (اگر لازم شد)
- Upcaster پیاده‌سازی شود
- Replay با upcasters کار کند

## Consequences

### مثبت:
- Event store قابل evolution است.
- Consumer‌ها می‌توانند چند نسخه را پشتیبانی کنند.
- Replay امن است (با upcasters).

### منفی:
- هر event یک فیلد اضافی دارد (`eventVersion`).
- Consumer‌ها پیچیده‌تر می‌شوند (version check).
- مستندات payload باید شامل version باشد.

## Alternatives Considered

### بدون Versioning
- **رد شد چون:** تغییر payload، consumer‌ها را می‌شکند.

### Schema Registry (مثل Confluent)
- **رد شد چون:** overhead زیاد برای CMMS. version field کافی است.

## References

- Martin Fowler: "Event Versioning"
- Confluent Schema Registry
- Constitution اصل ۶ (Migration Rollback — برای event schema rollback)
