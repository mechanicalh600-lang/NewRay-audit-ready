/**
 * Work Order Domain Events
 *
 * این event‌ها از WorkOrderAggregate نشأت می‌گیرند و توسط Repository
 * به Event Bus منتقل می‌شوند. هر event یک snapshot از تغییر است.
 */

import { createDomainEvent, DomainEvent } from '../../shared';

export const WORK_ORDER_EVENT_TYPES = {
  CREATED: 'work_order.created',
  SUBMITTED: 'work_order.submitted',
  APPROVED: 'work_order.approved',
  REJECTED: 'work_order.rejected',
  ASSIGNED: 'work_order.assigned',
  STARTED: 'work_order.started',
  HELD: 'work_order.held',
  RESUMED: 'work_order.resumed',
  COMPLETED: 'work_order.completed',
  CLOSED: 'work_order.closed',
  CANCELLED: 'work_order.cancelled',
  TRANSITION_REJECTED: 'work_order.transition_rejected',
} as const;

export type WorkOrderEventType = (typeof WORK_ORDER_EVENT_TYPES)[keyof typeof WORK_ORDER_EVENT_TYPES];

export const workOrderEvent = (
  eventType: WorkOrderEventType,
  workOrderId: string,
  actorId: string | undefined,
  payload: Record<string, unknown>
): DomainEvent =>
  createDomainEvent({
    eventType,
    aggregateId: workOrderId,
    aggregateType: 'WorkOrder',
    actorId,
    payload,
  });
