/**
 * WorkOrderAggregate — ریشه Aggregate دستور کار
 *
 * این قلب منطق تجاری CMMS است.
 * همه تغییرات وضعیت از طریق متدهای intentional این aggregate انجام می‌شود.
 *
 * invariantها (قوانین همیشه برقرار):
 * 1. status همیشه یکی از WORK_ORDER_STATES است
 * 2. اگر status = ASSIGNED/IN_PROGRESS، assigneeId نباید null باشد
 * 3. اگر status = COMPLETED، laborHours باید > 0 باشد
 * 4. CLOSED و CANCELLED پایانی‌اند — هیچ تغییری مجاز نیست
 * 5. trackingCode یکتا و غیرتهی است
 *
 * این aggregate State Machine را درون خود نگه می‌دارد.
 * هیچ service‌ای نباید مستقیماً status را set کند.
 */

import { AggregateRoot, Result, ok, err, invariantViolation, invalidTransition } from '../shared';
import { createWorkOrderStateMachine, WorkOrderState, WorkOrderContext, WorkOrderTrigger, WORK_ORDER_TRIGGERS } from './WorkOrderStateMachine';
import { workOrderEvent, WORK_ORDER_EVENT_TYPES } from './events';

// Re-export برای راحتی import کنندگان
export { WORK_ORDER_TRIGGERS, WORK_ORDER_STATES } from './WorkOrderStateMachine';
export type { WorkOrderState, WorkOrderTrigger } from './WorkOrderStateMachine';

export interface WorkOrderSnapshot {
  id: string;
  trackingCode: string;
  title: string;
  description: string;
  assetId: string | null;
  assigneeId: string | null;
  initiatorId: string;
  status: WorkOrderState;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  laborHours: number;
  laborCost: number;
  partsCost: number;
  totalCost: number; // محاسباتی: laborCost + partsCost (برای query راحتی)
  hasFailureReport: boolean;
  closedById: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}

export interface CreateWorkOrderInput {
  id: string;
  trackingCode: string;
  title: string;
  description?: string;
  assetId?: string | null;
  initiatorId: string;
  priority?: WorkOrderSnapshot['priority'];
}

export class WorkOrderAggregate extends AggregateRoot {
  private _trackingCode: string;
  private _title: string;
  private _description: string;
  private _assetId: string | null;
  private _assigneeId: string | null;
  private _initiatorId: string;
  private _status: WorkOrderState;
  private _priority: WorkOrderSnapshot['priority'];
  private _laborHours = 0;
  private _laborCost = 0;
  private _partsCost = 0;
  private _hasFailureReport = false;
  private _closedById: string | null = null;
  private _createdAt: string;
  private _updatedAt: string;

  private stateMachine = createWorkOrderStateMachine();

  /** Factory: ساخت Work Order تازه (همیشه در وضعیت DRAFT) */
  static create(input: CreateWorkOrderInput): Result<WorkOrderAggregate> {
    // invariant: trackingCode غیرتهی
    if (!input.trackingCode || input.trackingCode.trim() === '') {
      return err(invariantViolation('کد رهگیری دستور کار نمی‌تواند خالی باشد.'));
    }
    if (!input.title || input.title.trim() === '') {
      return err(invariantViolation('عنوان دستور کار نمی‌تواند خالی باشد.'));
    }
    if (!input.initiatorId) {
      return err(invariantViolation('ثبت‌کننده دستور کار باید مشخص باشد.'));
    }

    const now = new Date().toISOString();
    const wo = new WorkOrderAggregate(input.id, {
      id: input.id,
      trackingCode: input.trackingCode,
      title: input.title,
      description: input.description || '',
      assetId: input.assetId || null,
      assigneeId: null,
      initiatorId: input.initiatorId,
      status: 'DRAFT',
      priority: input.priority || 'MEDIUM',
      laborHours: 0,
      laborCost: 0,
      partsCost: 0,
      totalCost: 0,
      hasFailureReport: false,
      closedById: null,
      createdAt: now,
      updatedAt: now,
      version: 0,
    });

    wo.raise(
      workOrderEvent(WORK_ORDER_EVENT_TYPES.CREATED, input.id, input.initiatorId, {
        trackingCode: input.trackingCode,
        title: input.title,
        priority: wo._priority,
      })
    );

    return ok(wo);
  }

  /** Factory: بازسازی از snapshot (از DB) */
  static fromSnapshot(snapshot: WorkOrderSnapshot): WorkOrderAggregate {
    const wo = new WorkOrderAggregate(snapshot.id, snapshot);
    wo.setVersion(snapshot.version);
    return wo;
  }

  private constructor(id: string, snapshot: WorkOrderSnapshot) {
    super(id);
    this._trackingCode = snapshot.trackingCode;
    this._title = snapshot.title;
    this._description = snapshot.description;
    this._assetId = snapshot.assetId;
    this._assigneeId = snapshot.assigneeId;
    this._initiatorId = snapshot.initiatorId;
    this._status = snapshot.status;
    this._priority = snapshot.priority;
    this._laborHours = snapshot.laborHours;
    this._laborCost = snapshot.laborCost;
    this._partsCost = snapshot.partsCost;
    this._hasFailureReport = snapshot.hasFailureReport;
    this._closedById = snapshot.closedById;
    this._createdAt = snapshot.createdAt;
    this._updatedAt = snapshot.updatedAt;

    // همگام‌سازی state machine با وضعیت بازسازی‌شده
    this.stateMachine.restoreState(this._status);
  }

  // ===== Getters (فقط‌خواندنی) =====

  get trackingCode(): string { return this._trackingCode; }
  get title(): string { return this._title; }
  get description(): string { return this._description; }
  get assetId(): string | null { return this._assetId; }
  get assigneeId(): string | null { return this._assigneeId; }
  get initiatorId(): string { return this._initiatorId; }
  get status(): WorkOrderState { return this._status; }
  get priority(): WorkOrderSnapshot['priority'] { return this._priority; }
  get laborHours(): number { return this._laborHours; }
  get laborCost(): number { return this._laborCost; }
  get partsCost(): number { return this._partsCost; }
  get totalCost(): number { return this._laborCost + this._partsCost; }
  get hasFailureReport(): boolean { return this._hasFailureReport; }
  get closedById(): string | null { return this._closedById; }
  get createdAt(): string { return this._createdAt; }
  get updatedAt(): string { return this._updatedAt; }

  /** آیا کاربر می‌تواند این WO را در مرحله فعلی تغییر دهد؟ */
  get isMutable(): boolean {
    return this._status !== 'CLOSED' && this._status !== 'CANCELLED';
  }

  // ===== Behaviors (متدهای intentional) =====

  /** ثبت ساعت کار — فقط در IN_PROGRESS یا ON_HOLD */
  recordLabor(hours: number, cost: number, actorId: string): Result<void> {
    if (!this.isMutable) {
      return err(invariantViolation('دستور کار بسته‌شده قابل تغییر نیست.', { status: this._status }));
    }
    if (this._status !== 'IN_PROGRESS' && this._status !== 'ON_HOLD') {
      return err(invariantViolation('ثبت ساعت کار فقط در حالت در حال انجام یا توقف مجاز است.', { status: this._status }));
    }
    if (hours <= 0) {
      return err(invariantViolation('ساعت کار باید بزرگتر از صفر باشد.'));
    }
    if (cost < 0) {
      return err(invariantViolation('هزینه کار نمی‌تواند منفی باشد.'));
    }
    this._laborHours += hours;
    this._laborCost += cost;
    this._updatedAt = new Date().toISOString();
    return ok(undefined);
  }

  /** ثبت هزینه قطعه — در هر وضعیت قابل تغییر (قبل از CLOSE) */
  recordParts(cost: number, actorId: string): Result<void> {
    if (!this.isMutable) {
      return err(invariantViolation('دستور کار بسته‌شده قابل تغییر نیست.'));
    }
    if (cost < 0) {
      return err(invariantViolation('هزینه قطعه نمی‌تواند منفی باشد.'));
    }
    this._partsCost += cost;
    this._updatedAt = new Date().toISOString();
    return ok(undefined);
  }

  /** اختصاص مجری */
  assignTo(userId: string, actorId: string): Result<void> {
    if (!userId || userId.trim() === '') {
      return err(invariantViolation('شناسه مجری نمی‌تواند خالی باشد.'));
    }
    this._assigneeId = userId;
    // اگر در APPROVED بود، trigger می‌کنیم تا به ASSIGNED برود
    if (this._status === 'APPROVED') {
      return this.applyTrigger(WORK_ORDER_TRIGGERS.ASSIGN, actorId);
    }
    this._updatedAt = new Date().toISOString();
    return ok(undefined);
  }

  /**
   * اجرای یک trigger روی state machine.
   * این متد core تغییر وضعیت است — همه متدهای دیگر (submit, start, complete...)
   * به این متد delegates می‌کنند.
   */
  private applyTrigger(trigger: WorkOrderTrigger, actorId: string): Result<void> {
    const context: WorkOrderContext = {
      assigneeId: this._assigneeId,
      laborHours: this._laborHours,
      hasFailureReport: this._hasFailureReport,
      requiresApproval: false,
      closedById: this._closedById,
    };

    const result = this.stateMachine.trigger(trigger, context);
    if (!result.ok) {
      // ثبت event رد شدن (برای audit)
      this.raise(
        workOrderEvent(WORK_ORDER_EVENT_TYPES.TRANSITION_REJECTED, this.id, actorId, {
          trigger,
          from: this._status,
          reason: result.reason,
        })
      );
      return err(invalidTransition(this._status, trigger, { reason: result.reason }));
    }

    const previousStatus = this._status;
    this._status = result.newState!;
    this._updatedAt = new Date().toISOString();

    // انتشار event متناظر با trigger
    const eventType = this.triggerToEventType(trigger);
    if (eventType) {
      this.raise(
        workOrderEvent(eventType, this.id, actorId, {
          from: previousStatus,
          to: this._status,
          trackingCode: this._trackingCode,
        })
      );
    }

    return ok(undefined);
  }

  // ===== Public transition helpers =====

  submit(actorId: string): Result<void> { return this.applyTrigger(WORK_ORDER_TRIGGERS.SUBMIT, actorId); }
  approve(actorId: string): Result<void> { return this.applyTrigger(WORK_ORDER_TRIGGERS.APPROVE, actorId); }
  reject(actorId: string): Result<void> { return this.applyTrigger(WORK_ORDER_TRIGGERS.REJECT, actorId); }
  start(actorId: string): Result<void> { return this.applyTrigger(WORK_ORDER_TRIGGERS.START, actorId); }
  hold(actorId: string): Result<void> { return this.applyTrigger(WORK_ORDER_TRIGGERS.HOLD, actorId); }
  resume(actorId: string): Result<void> { return this.applyTrigger(WORK_ORDER_TRIGGERS.RESUME, actorId); }
  complete(actorId: string): Result<void> { return this.applyTrigger(WORK_ORDER_TRIGGERS.COMPLETE, actorId); }
  close(actorId: string): Result<void> {
    this._closedById = actorId;
    return this.applyTrigger(WORK_ORDER_TRIGGERS.CLOSE, actorId);
  }
  cancel(actorId: string): Result<void> { return this.applyTrigger(WORK_ORDER_TRIGGERS.CANCEL, actorId); }

  /** trigger‌های مجاز از وضعیت فعلی — برای UI (نمایش دکمه‌ها) */
  availableActions(): WorkOrderTrigger[] {
    return this.stateMachine.availableTriggers() as WorkOrderTrigger[];
  }

  /** آیا یک trigger خاص اکنون مجاز است؟ (برای disable دکمه) */
  canTrigger(trigger: WorkOrderTrigger): { ok: boolean; reason?: string } {
    const context: WorkOrderContext = {
      assigneeId: this._assigneeId,
      laborHours: this._laborHours,
      hasFailureReport: this._hasFailureReport,
      requiresApproval: false,
      closedById: this._closedById,
    };
    return this.stateMachine.canTrigger(trigger, context);
  }

  // ===== Snapshot =====

  toSnapshot(): Readonly<WorkOrderSnapshot> {
    return Object.freeze({
      id: this.id,
      trackingCode: this._trackingCode,
      title: this._title,
      description: this._description,
      assetId: this._assetId,
      assigneeId: this._assigneeId,
      initiatorId: this._initiatorId,
      status: this._status,
      priority: this._priority,
      laborHours: this._laborHours,
      laborCost: this._laborCost,
      partsCost: this._partsCost,
      totalCost: this._laborCost + this._partsCost,
      hasFailureReport: this._hasFailureReport,
      closedById: this._closedById,
      createdAt: this._createdAt,
      updatedAt: this._updatedAt,
      version: this.version,
    } as WorkOrderSnapshot);
  }

  fromSnapshot(snapshot: Readonly<Record<string, unknown>>): void {
    // در این aggregate از static fromSnapshot استفاده می‌کنیم
    throw new Error('Use WorkOrderAggregate.fromSnapshot() static method instead.');
  }

  // ===== Helpers =====

  private triggerToEventType(trigger: WorkOrderTrigger) {
    const map: Partial<Record<WorkOrderTrigger, typeof WORK_ORDER_EVENT_TYPES[keyof typeof WORK_ORDER_EVENT_TYPES]>> = {
      [WORK_ORDER_TRIGGERS.SUBMIT]: WORK_ORDER_EVENT_TYPES.SUBMITTED,
      [WORK_ORDER_TRIGGERS.APPROVE]: WORK_ORDER_EVENT_TYPES.APPROVED,
      [WORK_ORDER_TRIGGERS.REJECT]: WORK_ORDER_EVENT_TYPES.REJECTED,
      [WORK_ORDER_TRIGGERS.ASSIGN]: WORK_ORDER_EVENT_TYPES.ASSIGNED,
      [WORK_ORDER_TRIGGERS.START]: WORK_ORDER_EVENT_TYPES.STARTED,
      [WORK_ORDER_TRIGGERS.HOLD]: WORK_ORDER_EVENT_TYPES.HELD,
      [WORK_ORDER_TRIGGERS.RESUME]: WORK_ORDER_EVENT_TYPES.RESUMED,
      [WORK_ORDER_TRIGGERS.COMPLETE]: WORK_ORDER_EVENT_TYPES.COMPLETED,
      [WORK_ORDER_TRIGGERS.CLOSE]: WORK_ORDER_EVENT_TYPES.CLOSED,
      [WORK_ORDER_TRIGGERS.CANCEL]: WORK_ORDER_EVENT_TYPES.CANCELLED,
    };
    return map[trigger];
  }
}
