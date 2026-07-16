/**
 * Work Order Domain Bridge — Test Suite
 *
 * بررسی bridge بین کد موجود و لایه Domain جدید.
 * این تست‌ها اطمینان می‌دهند که migration non-breaking است.
 */
import { describe, it, expect } from 'vitest';
import {
  mapStatusToWorkOrderState,
  mapActionToTrigger,
  buildWorkOrderAggregateFromDbRow,
  executeWorkOrderTransition,
  canExecuteWorkOrderAction,
  getAvailableWorkOrderActions,
} from '../workOrderDomainBridge';

describe('mapStatusToWorkOrderState', () => {
  it('کدهای انگلیسی', () => {
    expect(mapStatusToWorkOrderState('DRAFT')).toBe('DRAFT');
    expect(mapStatusToWorkOrderState('IN_PROGRESS')).toBe('IN_PROGRESS');
    expect(mapStatusToWorkOrderState('COMPLETED')).toBe('COMPLETED');
  });

  it('وضعیت‌های فارسی', () => {
    expect(mapStatusToWorkOrderState('پیش‌نویس')).toBe('DRAFT');
    expect(mapStatusToWorkOrderState('در حال انجام')).toBe('IN_PROGRESS');
    expect(mapStatusToWorkOrderState('بسته شده')).toBe('CLOSED');
  });

  it('وضعیت نامعتبر به DRAFT', () => {
    expect(mapStatusToWorkOrderState('UNKNOWN')).toBe('DRAFT');
    expect(mapStatusToWorkOrderState(null)).toBe('DRAFT');
    expect(mapStatusToWorkOrderState(undefined)).toBe('DRAFT');
  });

  it('case insensitive', () => {
    expect(mapStatusToWorkOrderState('draft')).toBe('DRAFT');
    expect(mapStatusToWorkOrderState('In_Progress')).toBe('IN_PROGRESS');
  });
});

describe('mapActionToTrigger', () => {
  it('اکشن‌های انگلیسی', () => {
    expect(mapActionToTrigger('submit')).toBe('submit');
    expect(mapActionToTrigger('approve')).toBe('approve');
    expect(mapActionToTrigger('cancel')).toBe('cancel');
  });

  it('اکشن‌های فارسی', () => {
    expect(mapActionToTrigger('ثبت')).toBe('submit');
    expect(mapActionToTrigger('تأیید')).toBe('approve');
    expect(mapActionToTrigger('لغو')).toBe('cancel');
  });

  it('اکشن نامعتبر null', () => {
    expect(mapActionToTrigger('unknown')).toBeNull();
  });
});

describe('buildWorkOrderAggregateFromDbRow', () => {
  it('ساخت aggregate از رکورد با snake_case', () => {
    const agg = buildWorkOrderAggregateFromDbRow({
      id: 'wo-1',
      tracking_code: 'WO-0001',
      title: 'تعمیر',
      initiator_id: 'u1',
      status: 'IN_PROGRESS',
      labor_hours: 2,
      labor_cost: 100,
      parts_cost: 50,
      created_at: '2024-01-01',
      updated_at: '2024-01-02',
    });
    expect(agg.id).toBe('wo-1');
    expect(agg.status).toBe('IN_PROGRESS');
    expect(agg.laborHours).toBe(2);
    expect(agg.totalCost).toBe(150);
  });

  it('ساخت aggregate از رکورد با camelCase', () => {
    const agg = buildWorkOrderAggregateFromDbRow({
      id: 'wo-2',
      trackingCode: 'WO-0002',
      title: 'تست',
      initiatorId: 'u2',
      status: 'DRAFT',
    });
    expect(agg.trackingCode).toBe('WO-0002');
    expect(agg.status).toBe('DRAFT');
  });
});

describe('executeWorkOrderTransition', () => {
  it('transition موفق: DRAFT → SUBMITTED', () => {
    const result = executeWorkOrderTransition({
      workOrder: {
        id: 'wo-1',
        tracking_code: 'WO-0001',
        title: 'تست',
        initiator_id: 'u1',
        status: 'DRAFT',
      },
      action: 'submit',
      actorId: 'u1',
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.newStatus).toBe('SUBMITTED');
      expect(result.value.events).toContain('work_order.submitted');
    }
  });

  it('🚫 transition نامعتبر رد می‌شود: CLOSED → IN_PROGRESS', () => {
    const result = executeWorkOrderTransition({
      workOrder: {
        id: 'wo-1',
        tracking_code: 'WO-0001',
        title: 'تست',
        initiator_id: 'u1',
        status: 'CLOSED',
      },
      action: 'start',
      actorId: 'u1',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe('INVALID_TRANSITION');
    }
  });

  it('اکشن نامعتبر رد می‌شود', () => {
    const result = executeWorkOrderTransition({
      workOrder: {
        id: 'wo-1',
        tracking_code: 'WO-0001',
        title: 'تست',
        initiator_id: 'u1',
        status: 'DRAFT',
      },
      action: 'unknown_action',
      actorId: 'u1',
    });
    expect(result.ok).toBe(false);
  });

  it('complete بدون laborHours رد می‌شود', () => {
    const result = executeWorkOrderTransition({
      workOrder: {
        id: 'wo-1',
        tracking_code: 'WO-0001',
        title: 'تست',
        initiator_id: 'u1',
        status: 'IN_PROGRESS',
        labor_hours: 0,
      },
      action: 'complete',
      actorId: 'u1',
    });
    expect(result.ok).toBe(false);
  });
});

describe('canExecuteWorkOrderAction', () => {
  it('بررسی مجاز بودن submit از DRAFT', () => {
    const check = canExecuteWorkOrderAction(
      { id: 'wo-1', tracking_code: 'WO-1', title: 't', initiator_id: 'u1', status: 'DRAFT' },
      'submit'
    );
    expect(check.ok).toBe(true);
  });

  it('بررسی غیرمجاز بودن complete از DRAFT', () => {
    const check = canExecuteWorkOrderAction(
      { id: 'wo-1', tracking_code: 'WO-1', title: 't', initiator_id: 'u1', status: 'DRAFT' },
      'complete'
    );
    expect(check.ok).toBe(false);
  });
});

describe('getAvailableWorkOrderActions', () => {
  it('DRAFT شامل submit و cancel', () => {
    const actions = getAvailableWorkOrderActions({
      id: 'wo-1',
      tracking_code: 'WO-1',
      title: 't',
      initiator_id: 'u1',
      status: 'DRAFT',
    });
    expect(actions).toContain('submit');
    expect(actions).toContain('cancel');
  });

  it('CLOSED لیست خالی', () => {
    const actions = getAvailableWorkOrderActions({
      id: 'wo-1',
      tracking_code: 'WO-1',
      title: 't',
      initiator_id: 'u1',
      status: 'CLOSED',
    });
    expect(actions).toHaveLength(0);
  });
});
