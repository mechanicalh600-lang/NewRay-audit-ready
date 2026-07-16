/**
 * Work Order State Machine Definition
 *
 * چرخه حیات استاندارد CMMS برای Work Order:
 *
 *   DRAFT ──submit──▶ APPROVED ──assign──▶ ASSIGNED ──start──▶ IN_PROGRESS
 *      │                │                      │                    │
 *      │                │                      │                    ├─hold──▶ ON_HOLD ──resume──▶ IN_PROGRESS
 *      │                │                      │                    │
 *      │                │                      │                    └─complete──▶ COMPLETED ──close──▶ CLOSED
 *      │                │                      │
 *      └──cancel────────┴──cancel──────────────┴──cancel──▶ CANCELLED
 *
 * قوانین کلیدی (invariantها):
 * - فقط DRAFT می‌تواند CANCEL شود بدون تأیید (بقیه نیاز به permission دارند)
 * - COMPLETED دیگر نمی‌تواند IN_PROGRESS شود (CTO: «نباید Closed → In Progress»)
 * - CLOSED حالت پایانی است
 * - CANCELLED حالت پایانی است
 */

import { StateMachineBuilder, StateMachine } from '../../lib/state-machine';

export const WORK_ORDER_STATES = [
  'DRAFT',
  'SUBMITTED',
  'APPROVED',
  'ASSIGNED',
  'IN_PROGRESS',
  'ON_HOLD',
  'COMPLETED',
  'CLOSED',
  'CANCELLED',
] as const;

export type WorkOrderState = (typeof WORK_ORDER_STATES)[number];

export const WORK_ORDER_TRIGGERS = {
  SUBMIT: 'submit',
  APPROVE: 'approve',
  REJECT: 'reject',
  ASSIGN: 'assign',
  START: 'start',
  HOLD: 'hold',
  RESUME: 'resume',
  COMPLETE: 'complete',
  CLOSE: 'close',
  CANCEL: 'cancel',
} as const;

export type WorkOrderTrigger = (typeof WORK_ORDER_TRIGGERS)[keyof typeof WORK_ORDER_TRIGGERS];

/** context که به guard و action داده می‌شود */
export interface WorkOrderContext {
  assigneeId: string | null;
  laborHours: number;
  hasFailureReport: boolean;
  requiresApproval: boolean;
  closedById: string | null;
}

/**
 * ساخت state machine تازه برای یک Work Order.
 * هر Aggregate نمونه مخصوص خودش را دارد (چون context مخصوص همان است).
 *
 * چرخه حیات:
 *   DRAFT ──submit──▶ SUBMITTED ──approve──▶ APPROVED ──assign──▶ ASSIGNED ──start──▶ IN_PROGRESS
 *                                                                              │
 *                                                                              ├─hold──▶ ON_HOLD ──resume──▶ IN_PROGRESS
 *                                                                              │
 *                                                                              └─complete──▶ COMPLETED ──close──▶ CLOSED
 *
 * CANCEL از DRAFT/SUBMITTED/APPROVED/ASSIGNED/IN_PROGRESS/ON_HOLD مجاز است.
 * REJECT از SUBMITTED به DRAFT برمی‌گردد (بازگشت به اصلاح).
 */
export function createWorkOrderStateMachine(): StateMachine<WorkOrderState, WorkOrderContext> {
  return new StateMachineBuilder<WorkOrderState, WorkOrderContext>()
    .setInitial('DRAFT')
    .addStates(...WORK_ORDER_STATES)
    .addFinalStates('CLOSED', 'CANCELLED')
    // DRAFT
    .addTransition({
      from: 'DRAFT',
      to: 'SUBMITTED',
      trigger: WORK_ORDER_TRIGGERS.SUBMIT,
    })
    .addTransition({
      from: 'DRAFT',
      to: 'CANCELLED',
      trigger: WORK_ORDER_TRIGGERS.CANCEL,
    })
    // SUBMITTED
    .addTransition({
      from: 'SUBMITTED',
      to: 'APPROVED',
      trigger: WORK_ORDER_TRIGGERS.APPROVE,
    })
    .addTransition({
      from: 'SUBMITTED',
      to: 'DRAFT',
      trigger: WORK_ORDER_TRIGGERS.REJECT,
    })
    .addTransition({
      from: 'SUBMITTED',
      to: 'CANCELLED',
      trigger: WORK_ORDER_TRIGGERS.CANCEL,
    })
    // APPROVED
    .addTransition({
      from: 'APPROVED',
      to: 'ASSIGNED',
      trigger: WORK_ORDER_TRIGGERS.ASSIGN,
      guard: (ctx) => ctx.assigneeId != null && ctx.assigneeId.trim() !== '',
      guardMessage: 'برای اختصاص، باید مجری مشخص شود.',
    })
    .addTransition({
      from: 'APPROVED',
      to: 'CANCELLED',
      trigger: WORK_ORDER_TRIGGERS.CANCEL,
    })
    // ASSIGNED
    .addTransition({
      from: 'ASSIGNED',
      to: 'IN_PROGRESS',
      trigger: WORK_ORDER_TRIGGERS.START,
    })
    .addTransition({
      from: 'ASSIGNED',
      to: 'CANCELLED',
      trigger: WORK_ORDER_TRIGGERS.CANCEL,
    })
    // IN_PROGRESS
    .addTransition({
      from: 'IN_PROGRESS',
      to: 'ON_HOLD',
      trigger: WORK_ORDER_TRIGGERS.HOLD,
    })
    .addTransition({
      from: 'IN_PROGRESS',
      to: 'COMPLETED',
      trigger: WORK_ORDER_TRIGGERS.COMPLETE,
      guard: (ctx) => ctx.laborHours > 0,
      guardMessage: 'برای تکمیل، باید ساعت کار ثبت شده باشد.',
      action: (ctx) => ({ ...ctx }),
    })
    .addTransition({
      from: 'IN_PROGRESS',
      to: 'CANCELLED',
      trigger: WORK_ORDER_TRIGGERS.CANCEL,
      guard: (ctx) => !ctx.hasFailureReport,
      guardMessage: 'دستور کاری که گزارش خرابی دارد نمی‌تواند لغو شود — ابتدا گزارش را ببندید.',
    })
    // ON_HOLD
    .addTransition({
      from: 'ON_HOLD',
      to: 'IN_PROGRESS',
      trigger: WORK_ORDER_TRIGGERS.RESUME,
    })
    .addTransition({
      from: 'ON_HOLD',
      to: 'CANCELLED',
      trigger: WORK_ORDER_TRIGGERS.CANCEL,
    })
    // COMPLETED — فقط CLOSE مجاز است (نه بازگشت به IN_PROGRESS! — نکته CTO)
    .addTransition({
      from: 'COMPLETED',
      to: 'CLOSED',
      trigger: WORK_ORDER_TRIGGERS.CLOSE,
      action: (ctx) => ({ ...ctx, closedById: ctx.closedById }),
    })
    // CLOSED و CANCELLED: پایانی، هیچ transition‌ای ندارند
    .build();
}
