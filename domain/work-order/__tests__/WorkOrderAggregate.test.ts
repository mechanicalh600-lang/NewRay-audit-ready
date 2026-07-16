/**
 * Work Order Aggregate — Test Suite
 *
 * این تست‌ها منطق تجاری CMMS را پوشش می‌دهند:
 * - creation با invariantها
 * - state transitions
 * - CTO's critical concern: «Closed → In Progress مجاز نیست»
 * - guard‌ها (laborHours برای complete، assignee برای assign)
 * - domain events
 * - snapshot round-trip
 * - immutability after CLOSE/CANCEL
 */

import { describe, it, expect } from 'vitest';
import { WorkOrderAggregate, WORK_ORDER_TRIGGERS } from '../WorkOrderAggregate';
import { WORK_ORDER_EVENT_TYPES } from '../events';

const ACTOR = 'user-1';
const ASSIGNEE = 'tech-1';

function createDraft(): WorkOrderAggregate {
  const result = WorkOrderAggregate.create({
    id: 'wo-1',
    trackingCode: 'WO-0001',
    title: 'تعمیر پمپ',
    initiatorId: ACTOR,
  });
  if (!result.ok) throw new Error('create failed: ' + result.error.message);
  return result.value;
}

function createStartedWO(): WorkOrderAggregate {
  const wo = createDraft();
  wo.submit(ACTOR);
  wo.approve(ACTOR);
  wo.assignTo(ASSIGNEE, ACTOR);
  wo.start(ACTOR);
  return wo;
}

describe('WorkOrderAggregate.create', () => {
  it('ساخت WO در وضعیت DRAFT', () => {
    const wo = createDraft();
    expect(wo.status).toBe('DRAFT');
    expect(wo.trackingCode).toBe('WO-0001');
    expect(wo.totalCost).toBe(0);
    expect(wo.isMutable).toBe(true);
  });

  it('رد ساخت با trackingCode خالی', () => {
    const result = WorkOrderAggregate.create({
      id: 'wo-1',
      trackingCode: '',
      title: 'test',
      initiatorId: ACTOR,
    });
    expect(result.ok).toBe(false);
    expect(result.error.kind).toBe('INVARIANT_VIOLATION');
  });

  it('رد ساخت با title خالی', () => {
    const result = WorkOrderAggregate.create({
      id: 'wo-1',
      trackingCode: 'WO-1',
      title: '',
      initiatorId: ACTOR,
    });
    expect(result.ok).toBe(false);
    expect(result.error.kind).toBe('INVARIANT_VIOLATION');
  });

  it('رد ساخت بدون initiatorId', () => {
    const result = WorkOrderAggregate.create({
      id: 'wo-1',
      trackingCode: 'WO-1',
      title: 'test',
      initiatorId: '',
    });
    expect(result.ok).toBe(false);
  });

  it('رویداد CREATED هنگام ساخت منتشر می‌شود', () => {
    const wo = createDraft();
    const createdEvents = wo.domainEvents.filter(
      (e) => e.eventType === WORK_ORDER_EVENT_TYPES.CREATED
    );
    expect(createdEvents).toHaveLength(1);
    expect(createdEvents[0].aggregateId).toBe('wo-1');
    expect(createdEvents[0].actorId).toBe(ACTOR);
  });
});

describe('WorkOrderAggregate — happy path', () => {
  it('DRAFT → APPROVED → ASSIGNED → IN_PROGRESS → COMPLETED → CLOSED', () => {
    const wo = createStartedWO();

    // ثبت ساعت کار (الزام برای COMPLETE)
    const laborResult = wo.recordLabor(2.5, 500000, ACTOR);
    expect(laborResult.ok).toBe(true);
    expect(wo.laborHours).toBe(2.5);
    expect(wo.laborCost).toBe(500000);

    // تکمیل
    const completeResult = wo.complete(ACTOR);
    expect(completeResult.ok).toBe(true);
    expect(wo.status).toBe('COMPLETED');

    // بستن
    const closeResult = wo.close(ACTOR);
    expect(closeResult.ok).toBe(true);
    expect(wo.status).toBe('CLOSED');
    expect(wo.closedById).toBe(ACTOR);
    expect(wo.isMutable).toBe(false);
  });

  it('هر transition رویداد متناظر منتشر می‌کند', () => {
    const wo = createStartedWO(); // submit + approve + assign + start
    wo.recordLabor(1, 100, ACTOR);
    wo.complete(ACTOR);

    const eventTypes = wo.domainEvents.map((e) => e.eventType);
    expect(eventTypes).toContain(WORK_ORDER_EVENT_TYPES.CREATED);
    expect(eventTypes).toContain(WORK_ORDER_EVENT_TYPES.SUBMITTED);
    expect(eventTypes).toContain(WORK_ORDER_EVENT_TYPES.APPROVED);
    expect(eventTypes).toContain(WORK_ORDER_EVENT_TYPES.ASSIGNED);
    expect(eventTypes).toContain(WORK_ORDER_EVENT_TYPES.STARTED);
    expect(eventTypes).toContain(WORK_ORDER_EVENT_TYPES.COMPLETED);
  });
});

describe('WorkOrderAggregate — CTO critical: invalid transitions blocked', () => {
  it('🚫 CLOSED نمی‌تواند به IN_PROGRESS برگردد', () => {
    const wo = createStartedWO();
    wo.recordLabor(1, 100, ACTOR);
    wo.complete(ACTOR);
    wo.close(ACTOR);
    expect(wo.status).toBe('CLOSED');

    // تلاش برای start — باید رد شود
    const result = wo.start(ACTOR);
    expect(result.ok).toBe(false);
    expect(result.error.kind).toBe('INVALID_TRANSITION');
    expect(wo.status).toBe('CLOSED'); // تغییر نکرده
  });

  it('🚫 COMPLETED نمی‌تواند به IN_PROGRESS برگردد', () => {
    const wo = createStartedWO();
    wo.recordLabor(1, 100, ACTOR);
    wo.complete(ACTOR);
    expect(wo.status).toBe('COMPLETED');

    const result = wo.start(ACTOR);
    expect(result.ok).toBe(false);
    expect(wo.status).toBe('COMPLETED');
  });

  it('🚫 CANCELLED نمی‌تواند به APPROVED برگردد', () => {
    const wo = createDraft();
    const cancelResult = wo.cancel(ACTOR);
    expect(cancelResult.ok).toBe(true);
    expect(wo.status).toBe('CANCELLED');

    const result = wo.submit(ACTOR);
    expect(result.ok).toBe(false);
    expect(wo.status).toBe('CANCELLED');
  });

  it('🚫 DRAFT نمی‌تواند مستقیم COMPLETE شود', () => {
    const wo = createDraft();
    const result = wo.complete(ACTOR);
    expect(result.ok).toBe(false);
    expect(wo.status).toBe('DRAFT');
  });

  it('🚫 IN_PROGRESS بدون ساعت کار نمی‌تواند COMPLETE شود', () => {
    const wo = createStartedWO();
    // بدون recordLabor
    const result = wo.complete(ACTOR);
    expect(result.ok).toBe(false);
    expect(result.error.kind).toBe('INVALID_TRANSITION');
    expect(wo.status).toBe('IN_PROGRESS');
  });

  it('🚫 APPROVED بدون assignee نمی‌تواند ASSIGNED شود', () => {
    const wo = createDraft();
    wo.submit(ACTOR);
    wo.approve(ACTOR);
    // بدون assignTo
    const result = wo.start(ACTOR);
    expect(result.ok).toBe(false); // چون هنوز ASSIGNED نشده
  });
});

describe('WorkOrderAggregate — hold/resume cycle', () => {
  it('IN_PROGRESS → ON_HOLD → IN_PROGRESS', () => {
    const wo = createStartedWO();
    const holdResult = wo.hold(ACTOR);
    expect(holdResult.ok).toBe(true);
    expect(wo.status).toBe('ON_HOLD');

    // در ON_HOLD هم می‌توان ساعت کار ثبت کرد
    const laborResult = wo.recordLabor(1, 200, ACTOR);
    expect(laborResult.ok).toBe(true);

    const resumeResult = wo.resume(ACTOR);
    expect(resumeResult.ok).toBe(true);
    expect(wo.status).toBe('IN_PROGRESS');
  });
});

describe('WorkOrderAggregate — labor/parts recording', () => {
  it('ثبت ساعت کار در DRAFT رد می‌شود', () => {
    const wo = createDraft();
    const result = wo.recordLabor(1, 100, ACTOR);
    expect(result.ok).toBe(false);
    expect(result.error.kind).toBe('INVARIANT_VIOLATION');
  });

  it('ثبت ساعت کار با ساعت <= 0 رد می‌شود', () => {
    const wo = createStartedWO();
    const result = wo.recordLabor(0, 100, ACTOR);
    expect(result.ok).toBe(false);
    expect(result.error.kind).toBe('INVARIANT_VIOLATION');
  });

  it('ثبت هزینه قطعه در CLOSED رد می‌شود', () => {
    const wo = createStartedWO();
    wo.recordLabor(1, 100, ACTOR);
    wo.complete(ACTOR);
    wo.close(ACTOR);
    const result = wo.recordParts(500, ACTOR);
    expect(result.ok).toBe(false);
    expect(wo.isMutable).toBe(false);
  });

  it('totalCost = laborCost + partsCost', () => {
    const wo = createStartedWO();
    wo.recordLabor(2, 300000, ACTOR);
    wo.recordParts(150000, ACTOR);
    expect(wo.totalCost).toBe(450000);
  });
});

describe('WorkOrderAggregate — snapshot', () => {
  it('round-trip snapshot', () => {
    const wo = createStartedWO();
    wo.recordLabor(2, 300000, ACTOR);
    wo.recordParts(150000, ACTOR);
    wo.complete(ACTOR);

    const snapshot = wo.toSnapshot();
    expect(snapshot.status).toBe('COMPLETED');
    expect(snapshot.laborHours).toBe(2);
    expect(snapshot.totalCost).toBe(450000);

    // بازسازی
    const restored = WorkOrderAggregate.fromSnapshot(snapshot as any);
    expect(restored.status).toBe('COMPLETED');
    expect(restored.trackingCode).toBe('WO-0001');
    expect(restored.totalCost).toBe(450000);
    expect(restored.version).toBe(wo.version);
  });

  it('snapshot immutable است', () => {
    const wo = createDraft();
    const snapshot = wo.toSnapshot() as any;
    expect(Object.isFrozen(snapshot)).toBe(true);
  });
});

describe('WorkOrderAggregate — availableActions & canTrigger', () => {
  it('availableActions برای DRAFT شامل submit و cancel', () => {
    const wo = createDraft();
    const actions = wo.availableActions();
    expect(actions).toContain(WORK_ORDER_TRIGGERS.SUBMIT);
    expect(actions).toContain(WORK_ORDER_TRIGGERS.CANCEL);
  });

  it('availableActions برای CLOSED خالی است', () => {
    const wo = createStartedWO();
    wo.recordLabor(1, 100, ACTOR);
    wo.complete(ACTOR);
    wo.close(ACTOR);
    expect(wo.availableActions()).toHaveLength(0);
  });

  it('canTrigger برای complete بدون laborHours رد می‌کند', () => {
    const wo = createStartedWO();
    const check = wo.canTrigger(WORK_ORDER_TRIGGERS.COMPLETE);
    expect(check.ok).toBe(false);
    expect(check.reason).toContain('ساعت کار');
  });
});

describe('WorkOrderAggregate — transition_rejected event برای audit', () => {
  it('تلاش ناموفق transition رویداد TRANSITION_REJECTED منتشر می‌کند', () => {
    const wo = createStartedWO();
    // بدون laborHours، complete رد می‌شود
    wo.complete(ACTOR);

    const rejectedEvents = wo.domainEvents.filter(
      (e) => e.eventType === WORK_ORDER_EVENT_TYPES.TRANSITION_REJECTED
    );
    expect(rejectedEvents.length).toBeGreaterThan(0);
    expect(rejectedEvents[0].payload).toHaveProperty('reason');
  });
});
