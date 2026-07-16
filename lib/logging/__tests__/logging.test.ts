/**
 * Three-Layer Logging — Test Suite
 *
 * پوشش:
 * - هر سه لایه (System/Audit/Business) به sink می‌نویسند
 * - level filtering در SystemLog
 * - MultiSink همزمان می‌نویسد
 * - AuditLog قبل/بعد را ذخیره می‌کند
 * - BusinessLog kpiImpact را ذخیره می‌کند
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SystemLog, AuditLog, BusinessLog, InMemoryLogSink, MultiSink, ConsoleLogSink, LogLayer } from '../index';

describe('InMemoryLogSink', () => {
  it('write و filter', () => {
    const sink = new InMemoryLogSink();
    sink.write({ layer: 'system', level: 'INFO', timestamp: 't1', message: 'hello' });
    sink.write({ layer: 'audit', level: 'INFO', timestamp: 't2', message: 'audit-1' });
    sink.write({ layer: 'system', level: 'ERROR', timestamp: 't3', message: 'oops' });

    expect(sink.entries).toHaveLength(3);
    expect(sink.filter('system')).toHaveLength(2);
    expect(sink.filter('audit')).toHaveLength(1);
    expect(sink.filter('system', 'ERROR')).toHaveLength(1);
  });

  it('maxEntries حافظه را محدود می‌کند', () => {
    const sink = new InMemoryLogSink(3);
    for (let i = 0; i < 5; i++) {
      sink.write({ layer: 'system', level: 'INFO', timestamp: `t${i}`, message: `m${i}` });
    }
    expect(sink.entries).toHaveLength(3);
    expect(sink.entries[0].message).toBe('m4'); // آخرین
  });

  it('clear همه را پاک می‌کند', () => {
    const sink = new InMemoryLogSink();
    sink.write({ layer: 'system', level: 'INFO', timestamp: 't', message: 'x' });
    sink.clear();
    expect(sink.entries).toHaveLength(0);
  });
});

describe('SystemLog', () => {
  let sink: InMemoryLogSink;
  let log: SystemLog;

  beforeEach(() => {
    sink = new InMemoryLogSink();
    log = new SystemLog(sink, 'test-module', 'INFO');
  });

  it('info نوشته می‌شود', () => {
    log.info('test message', { userId: 'u1' });
    expect(sink.entries).toHaveLength(1);
    expect(sink.entries[0].layer).toBe('system');
    expect(sink.entries[0].level).toBe('INFO');
    expect(sink.entries[0].message).toBe('test message');
    expect(sink.entries[0].context?.userId).toBe('u1');
    expect(sink.entries[0].context?.module).toBe('test-module');
  });

  it('debug فیلتر می‌شود وقتی minLevel=INFO', () => {
    log.debug('should be filtered');
    expect(sink.entries).toHaveLength(0);
  });

  it('error و fatal همیشه نوشته می‌شوند', () => {
    log.error('err');
    log.fatal('fatal');
    expect(sink.entries).toHaveLength(2);
  });

  it('setMinLevel دینامیک', () => {
    log.setMinLevel('WARN');
    log.info('filtered');
    log.warn('kept');
    expect(sink.entries).toHaveLength(1);
    expect(sink.entries[0].message).toBe('kept');
  });

  it('child module جدا', () => {
    const child = log.child('child-module');
    child.info('from child');
    expect(sink.entries[0].context?.module).toBe('child-module');
  });
});

describe('AuditLog', () => {
  let sink: InMemoryLogSink;
  let audit: AuditLog;

  beforeEach(() => {
    sink = new InMemoryLogSink();
    audit = new AuditLog(sink);
  });

  it('record قبل/بعد و actor را ذخیره می‌کند', () => {
    audit.record({
      actorId: 'user-1',
      actorName: 'علی',
      action: 'UPDATE',
      entityType: 'work_order',
      entityId: 'wo-1',
      before: { status: 'DRAFT' },
      after: { status: 'APPROVED' },
      ip: '192.168.1.1',
      traceId: 'trace-1',
    });
    expect(sink.entries).toHaveLength(1);
    const e = sink.entries[0];
    expect(e.layer).toBe('audit');
    expect(e.context?.action).toBe('UPDATE');
    expect(e.context?.actorId).toBe('user-1');
    expect(e.context?.before).toEqual({ status: 'DRAFT' });
    expect(e.context?.after).toEqual({ status: 'APPROVED' });
    expect(e.context?.ip).toBe('192.168.1.1');
  });

  it('record بدون before (مثلاً CREATE)', () => {
    audit.record({
      actorId: 'user-1',
      action: 'CREATE',
      entityType: 'asset',
      entityId: 'a-1',
      after: { name: 'پمپ' },
    });
    expect(sink.entries[0].context?.before).toBeUndefined();
  });
});

describe('BusinessLog', () => {
  let sink: InMemoryLogSink;
  let business: BusinessLog;

  beforeEach(() => {
    sink = new InMemoryLogSink();
    business = new BusinessLog(sink);
  });

  it('record domain event', () => {
    business.record({
      eventType: 'work_order.created',
      aggregateType: 'WorkOrder',
      aggregateId: 'wo-1',
      actorId: 'user-1',
      payload: { trackingCode: 'WO-0001' },
      traceId: 'trace-1',
    });
    expect(sink.entries).toHaveLength(1);
    const e = sink.entries[0];
    expect(e.layer).toBe('business');
    expect(e.context?.eventType).toBe('work_order.created');
    expect(e.context?.aggregateType).toBe('WorkOrder');
  });

  it('record با kpiImpact', () => {
    business.record({
      eventType: 'work_order.completed',
      aggregateType: 'WorkOrder',
      aggregateId: 'wo-1',
      payload: {},
      kpiImpact: [
        { metric: 'completed_count', delta: 1 },
        { metric: 'avg_completion_hours', delta: -2.5 },
      ],
    });
    expect(sink.entries[0].context?.kpiImpact).toHaveLength(2);
  });
});

describe('MultiSink', () => {
  it('همزمان به چند sink می‌نویسد', async () => {
    const sink1 = new InMemoryLogSink();
    const sink2 = new InMemoryLogSink();
    const multi = new MultiSink([sink1, sink2]);

    await multi.write({ layer: 'system', level: 'INFO', timestamp: 't', message: 'both' });

    expect(sink1.entries).toHaveLength(1);
    expect(sink2.entries).toHaveLength(1);
  });

  it('اگر یک sink خطا دهد، بقیه اجرا می‌شوند', async () => {
    const badSink = { write: () => { throw new Error('boom'); } };
    const goodSink = new InMemoryLogSink();
    const multi = new MultiSink([badSink, goodSink]);

    await multi.write({ layer: 'system', level: 'INFO', timestamp: 't', message: 'x' });
    expect(goodSink.entries).toHaveLength(1);
  });
});

describe('ConsoleLogSink', () => {
  it('برای ERROR از console.error استفاده می‌کند', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const sink = new ConsoleLogSink();
    sink.write({ layer: 'system', level: 'ERROR', timestamp: 't', message: 'err' });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('برای INFO از console.log استفاده می‌کند', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const sink = new ConsoleLogSink();
    sink.write({ layer: 'system', level: 'INFO', timestamp: 't', message: 'info' });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('Three-Layer separation (CTO نکته ۷)', () => {
  it('هر لایه به sink جدا می‌نویسد', () => {
    const systemSink = new InMemoryLogSink();
    const auditSink = new InMemoryLogSink();
    const businessSink = new InMemoryLogSink();

    const systemLog = new SystemLog(systemSink);
    const auditLog = new AuditLog(auditSink);
    const businessLog = new BusinessLog(businessSink);

    systemLog.error('DB connection failed');
    auditLog.record({
      actorId: 'u1',
      action: 'DELETE',
      entityType: 'work_order',
      entityId: 'wo-1',
    });
    businessLog.record({
      eventType: 'work_order.cancelled',
      aggregateType: 'WorkOrder',
      aggregateId: 'wo-1',
      payload: {},
    });

    // هر sink فقط لایه خودش را دارد
    expect(systemSink.entries.every((e) => e.layer === 'system')).toBe(true);
    expect(auditSink.entries.every((e) => e.layer === 'audit')).toBe(true);
    expect(businessSink.entries.every((e) => e.layer === 'business')).toBe(true);
  });
});
