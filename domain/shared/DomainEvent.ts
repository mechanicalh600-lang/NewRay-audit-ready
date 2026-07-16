/**
 * DomainEvent — رویدادهای دامنه که از Aggregate‌ها نشأت می‌گیرند
 *
 * تفاوت با Event Bus عمومی:
 * - Domain Event همیشه اسم نوع‌دار دارد (WorkOrderCreated، نه string)
 * - همیشه aggregateId و occurredAt دارد
 * - immutable است
 *
 * مسیر: Aggregate → collect event → Repository ذخیره می‌کند → Event Bus منتشر می‌کند
 */

export interface DomainEvent {
  /** نام نوع event، مثلاً "work_order.created" */
  readonly eventType: string;
  /** شناسه aggregate که این event از آن نشأت گرفت */
  readonly aggregateId: string;
  /** نوع aggregate، مثلاً "WorkOrder" */
  readonly aggregateType: string;
  /** زمان وقوع (ISO) */
  readonly occurredAt: string;
  /** کاربری که عمل را انجام داد */
  readonly actorId?: string;
  /** داده‌های مخصوص event */
  readonly payload: Readonly<Record<string, unknown>>;
  /** شناسه یکتا برای idempotency */
  readonly eventId: string;
}

let counter = 0;
const generateEventId = (): string => {
  counter += 1;
  return `evt-${Date.now()}-${counter}-${Math.random().toString(36).slice(2, 8)}`;
};

export const createDomainEvent = (params: {
  eventType: string;
  aggregateId: string;
  aggregateType: string;
  actorId?: string;
  payload?: Record<string, unknown>;
  occurredAt?: string;
}): DomainEvent => ({
  eventId: generateEventId(),
  eventType: params.eventType,
  aggregateId: params.aggregateId,
  aggregateType: params.aggregateType,
  actorId: params.actorId,
  payload: Object.freeze({ ...(params.payload || {}) }),
  occurredAt: params.occurredAt || new Date().toISOString(),
});
