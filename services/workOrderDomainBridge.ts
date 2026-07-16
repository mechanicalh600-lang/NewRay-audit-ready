/**
 * Work Order Domain Bridge
 *
 * این فایل پل بین کد موجود (Service محور) و لایه Domain جدید (DDD) است.
 *
 * استراتژی migration (non-breaking):
 * 1. کد موجود (WorkOrders.tsx, workflowEngine.ts) دست‌نخورده باقی می‌ماند.
 * 2. این bridge یک entry point اختیاری فراهم می‌کند که:
 *    - وضعیت فعلی WO را به WorkOrderAggregate تبدیل می‌کند
 *    - transition را از طریق State Machine انجام می‌دهد
 *    - اگر موفق بود، نتیجه را به فرمت مورد انتظار کد موجود برمی‌گرداند
 * 3. به‌تدریج، کامپوننت‌ها از bridge به aggregate مستقیم مهاجرت می‌کنند.
 *
 * این الگو "Strangler Fig Pattern" است — جایگزینی تدریجی به‌جای rewrite بزرگ.
 */

import { WorkOrderAggregate, WorkOrderState, WorkOrderTrigger, WORK_ORDER_TRIGGERS, WorkOrderSnapshot } from '../domain/work-order';
import { Result, ok, err, invalidTransition } from '../domain/shared';
import { businessLog, auditLog } from '../lib/logging';
import { eventBus } from '../lib/event-bus';

/**
 * تبدیل وضعیت موجود (string) به WorkOrderState.
 * وضعیت‌های موجود ممکن است فارسی یا کدهای متفاوت باشند.
 */
const STATUS_MAP: Record<string, WorkOrderState> = {
  // کدهای انگلیسی
  'DRAFT': 'DRAFT',
  'DRAFTED': 'DRAFT',
  'SUBMITTED': 'SUBMITTED',
  'PENDING': 'SUBMITTED',
  'PENDING_APPROVAL': 'SUBMITTED',
  'APPROVED': 'APPROVED',
  'ASSIGNED': 'ASSIGNED',
  'IN_PROGRESS': 'IN_PROGRESS',
  'IN-PROGRESS': 'IN_PROGRESS',
  'ON_HOLD': 'ON_HOLD',
  'ONHOLD': 'ON_HOLD',
  'COMPLETED': 'COMPLETED',
  'DONE': 'COMPLETED',
  'CLOSED': 'CLOSED',
  'FINISHED': 'CLOSED',
  'CANCELLED': 'CANCELLED',
  'CANCELED': 'CANCELLED',
  // وضعیت‌های فارسی رایج
  'پیش‌نویس': 'DRAFT',
  'ثبت شده': 'SUBMITTED',
  'در انتظار تأیید': 'SUBMITTED',
  'تأیید شده': 'APPROVED',
  'اختصاص یافته': 'ASSIGNED',
  'در حال انجام': 'IN_PROGRESS',
  'متوقف': 'ON_HOLD',
  'تکمیل شده': 'COMPLETED',
  'بسته شده': 'CLOSED',
  'لغو شده': 'CANCELLED',
};

export function mapStatusToWorkOrderState(status: string | undefined | null): WorkOrderState {
  if (!status) return 'DRAFT';
  const upper = String(status).trim().toUpperCase();
  return STATUS_MAP[upper] || STATUS_MAP[String(status).trim()] || 'DRAFT';
}

/**
 * تبدیل trigger‌های موجود به WorkOrderTrigger.
 */
const TRIGGER_MAP: Record<string, WorkOrderTrigger> = {
  'submit': WORK_ORDER_TRIGGERS.SUBMIT,
  'ثبت': WORK_ORDER_TRIGGERS.SUBMIT,
  'approve': WORK_ORDER_TRIGGERS.APPROVE,
  'تأیید': WORK_ORDER_TRIGGERS.APPROVE,
  'reject': WORK_ORDER_TRIGGERS.REJECT,
  'رد': WORK_ORDER_TRIGGERS.REJECT,
  'assign': WORK_ORDER_TRIGGERS.ASSIGN,
  'اختصاص': WORK_ORDER_TRIGGERS.ASSIGN,
  'start': WORK_ORDER_TRIGGERS.START,
  'شروع': WORK_ORDER_TRIGGERS.START,
  'hold': WORK_ORDER_TRIGGERS.HOLD,
  'توقف': WORK_ORDER_TRIGGERS.HOLD,
  'resume': WORK_ORDER_TRIGGERS.RESUME,
  'ادامه': WORK_ORDER_TRIGGERS.RESUME,
  'complete': WORK_ORDER_TRIGGERS.COMPLETE,
  'تکمیل': WORK_ORDER_TRIGGERS.COMPLETE,
  'close': WORK_ORDER_TRIGGERS.CLOSE,
  'بستن': WORK_ORDER_TRIGGERS.CLOSE,
  'cancel': WORK_ORDER_TRIGGERS.CANCEL,
  'لغو': WORK_ORDER_TRIGGERS.CANCEL,
};

export function mapActionToTrigger(action: string): WorkOrderTrigger | null {
  return TRIGGER_MAP[String(action).trim().toLowerCase()] || TRIGGER_MAP[String(action).trim()] || null;
}

/**
 * ساخت WorkOrderAggregate از داده‌های موجود در DB.
 * این متد برای "بازسازی" aggregate از رکورد موجود استفاده می‌شود.
 */
export function buildWorkOrderAggregateFromDbRow(row: {
  id: string;
  tracking_code?: string;
  trackingCode?: string;
  title: string;
  description?: string;
  asset_id?: string | null;
  assetId?: string | null;
  assignee_id?: string | null;
  assigneeId?: string | null;
  initiator_id?: string;
  initiatorId?: string;
  status?: string;
  priority?: string;
  labor_hours?: number;
  laborHours?: number;
  labor_cost?: number;
  laborCost?: number;
  parts_cost?: number;
  partsCost?: number;
  has_failure_report?: boolean;
  hasFailureReport?: boolean;
  closed_by_id?: string | null;
  closedById?: string | null;
  created_at?: string;
  createdAt?: string;
  updated_at?: string;
  updatedAt?: string;
  version?: number;
}): WorkOrderAggregate {
  const snapshot: WorkOrderSnapshot = {
    id: String(row.id),
    trackingCode: String(row.tracking_code || row.trackingCode || ''),
    title: String(row.title || ''),
    description: String(row.description || ''),
    assetId: row.asset_id ?? row.assetId ?? null,
    assigneeId: row.assignee_id ?? row.assigneeId ?? null,
    initiatorId: String(row.initiator_id || row.initiatorId || ''),
    status: mapStatusToWorkOrderState(row.status),
    priority: (String(row.priority || 'MEDIUM').toUpperCase() as WorkOrderSnapshot['priority']) || 'MEDIUM',
    laborHours: Number(row.labor_hours || row.laborHours || 0),
    laborCost: Number(row.labor_cost || row.laborCost || 0),
    partsCost: Number(row.parts_cost || row.partsCost || 0),
    totalCost: Number(row.labor_cost || row.laborCost || 0) + Number(row.parts_cost || row.partsCost || 0),
    hasFailureReport: Boolean(row.has_failure_report ?? row.hasFailureReport ?? false),
    closedById: row.closed_by_id ?? row.closedById ?? null,
    createdAt: row.created_at || row.createdAt || new Date().toISOString(),
    updatedAt: row.updated_at || row.updatedAt || new Date().toISOString(),
    version: Number(row.version || 0),
  };
  return WorkOrderAggregate.fromSnapshot(snapshot);
}

/**
 * اجرای یک transition روی Work Order از طریق Domain Aggregate.
 *
 * این متد:
 * 1. Aggregate را از داده DB می‌سازد
 * 2. transition را اجرا می‌کند (با بررسی State Machine)
 * 3. اگر موفق بود، domain events را به Event Bus منتشر می‌کند
 * 4. audit و business log می‌نویسد
 * 5. نتیجه را به فرمت مورد انتظار کد موجود برمی‌گرداند
 *
 * @returns Result با snapshot جدید اگر موفق، یا خطای واضح اگر نه.
 */
export interface TransitionInput {
  workOrder: Parameters<typeof buildWorkOrderAggregateFromDbRow>[0];
  action: string; // trigger یا label اکشن
  actorId: string;
  actorName?: string;
  comment?: string;
}

export interface TransitionOutput {
  newStatus: WorkOrderState;
  snapshot: WorkOrderSnapshot;
  events: string[]; // eventType‌های منتشرشده
}

export function executeWorkOrderTransition(input: TransitionInput): Result<TransitionOutput> {
  const { workOrder, action, actorId, actorName, comment } = input;

  const trigger = mapActionToTrigger(action);
  if (!trigger) {
    return err(invalidTransition('?', action, { reason: 'اکشن نامعتبر' }));
  }

  // ساخت aggregate از داده موجود
  const aggregate = buildWorkOrderAggregateFromDbRow(workOrder);

  // بررسی آیا این trigger از وضعیت فعلی مجاز است (برای UX بهتر)
  const canTrigger = aggregate.canTrigger(trigger);
  if (!canTrigger.ok) {
    return err(invalidTransition(aggregate.status, trigger, { reason: canTrigger.reason }));
  }

  // اجرای trigger بر اساس نوع آن
  let result: Result<void>;
  switch (trigger) {
    case WORK_ORDER_TRIGGERS.SUBMIT: result = aggregate.submit(actorId); break;
    case WORK_ORDER_TRIGGERS.APPROVE: result = aggregate.approve(actorId); break;
    case WORK_ORDER_TRIGGERS.REJECT: result = aggregate.reject(actorId); break;
    case WORK_ORDER_TRIGGERS.START: result = aggregate.start(actorId); break;
    case WORK_ORDER_TRIGGERS.HOLD: result = aggregate.hold(actorId); break;
    case WORK_ORDER_TRIGGERS.RESUME: result = aggregate.resume(actorId); break;
    case WORK_ORDER_TRIGGERS.COMPLETE: result = aggregate.complete(actorId); break;
    case WORK_ORDER_TRIGGERS.CLOSE: result = aggregate.close(actorId); break;
    case WORK_ORDER_TRIGGERS.CANCEL: result = aggregate.cancel(actorId); break;
    case WORK_ORDER_TRIGGERS.ASSIGN:
      // assign نیاز به assigneeId دارد که در داده موجود است
      result = aggregate.assignTo(workOrder.assignee_id || workOrder.assigneeId || '', actorId);
      break;
    default:
      return err(invalidTransition(aggregate.status, trigger));
  }

  if (!result.ok) {
    // ثبت در business log: transition ناموفق
    businessLog.record({
      eventType: 'work_order.transition_rejected',
      aggregateType: 'WorkOrder',
      aggregateId: aggregate.id,
      actorId,
      payload: { from: aggregate.status, trigger, reason: result.error.message },
    });
    return result;
  }

  const newSnapshot = aggregate.toSnapshot();
  const eventTypes = aggregate.domainEvents.map((e) => e.eventType);

  // انتشار domain events به Event Bus
  for (const event of aggregate.domainEvents) {
    eventBus.publish(event).catch(() => {
      // non-blocking — اگر Event Bus در دسترس نباشد
    });
  }
  aggregate.clearDomainEvents();

  // audit log
  auditLog.record({
    actorId,
    actorName,
    action: trigger.toUpperCase(),
    entityType: 'work_order',
    entityId: aggregate.id,
    before: { status: workOrder.status },
    after: { status: newSnapshot.status },
    reason: comment,
  });

  // business log
  businessLog.record({
    eventType: `work_order.${trigger}`,
    aggregateType: 'WorkOrder',
    aggregateId: aggregate.id,
    actorId,
    payload: { from: workOrder.status, to: newSnapshot.status, trackingCode: newSnapshot.trackingCode },
  });

  return ok({
    newStatus: newSnapshot.status,
    snapshot: newSnapshot,
    events: eventTypes,
  });
}

/**
 * بررسی آیا یک action روی Work Order مجاز است — برای UI (نمایش/مخفی دکمه‌ها).
 */
export function canExecuteWorkOrderAction(
  workOrder: Parameters<typeof buildWorkOrderAggregateFromDbRow>[0],
  action: string
): { ok: boolean; reason?: string } {
  const trigger = mapActionToTrigger(action);
  if (!trigger) return { ok: false, reason: 'اکشن نامعتبر' };
  const aggregate = buildWorkOrderAggregateFromDbRow(workOrder);
  return aggregate.canTrigger(trigger);
}

/**
 * لیست action‌های مجاز برای یک Work Order — برای UI.
 */
export function getAvailableWorkOrderActions(
  workOrder: Parameters<typeof buildWorkOrderAggregateFromDbRow>[0]
): WorkOrderTrigger[] {
  const aggregate = buildWorkOrderAggregateFromDbRow(workOrder);
  return aggregate.availableActions();
}
