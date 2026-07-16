/**
 * DI Container — Test Suite
 *
 * پاسخ به نقد CTO: «اگر همه چیز new کند، بعداً تست سخت می‌شود.»
 *
 * این تست‌ها نشان می‌دهند که:
 * - register/resolve کار می‌کند
 * - singleton caching
 * - override برای mock در تست
 * - reset پاک کردن cache
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { container, DI_TOKENS } from '../container';

class MockWorkOrderRepo {
  findCalled = false;
  async findById(id: string) {
    this.findCalled = true;
    return { ok: true, value: { id } };
  }
}

class RealWorkOrderRepo {
  type = 'real';
}

describe('DI Container', () => {
  beforeEach(() => {
    container.clear();
  });

  it('register و resolve', () => {
    container.register('test', () => ({ value: 42 }));
    const result = container.resolve<{ value: number }>('test');
    expect(result.value).toBe(42);
  });

  it('resolve نام ثبت‌نشده خطا می‌اندازد', () => {
    expect(() => container.resolve('not-registered')).toThrow('ثبت نشده');
  });

  it('singleton: فقط یک نمونه ساخته می‌شود', () => {
    let counter = 0;
    container.register(
      'counter',
      () => {
        counter += 1;
        return { id: counter };
      },
      true // singleton
    );
    const a = container.resolve<{ id: number }>('counter');
    const b = container.resolve<{ id: number }>('counter');
    expect(a.id).toBe(1);
    expect(b.id).toBe(1); // همان نمونه
    expect(counter).toBe(1); // factory یک‌بار صدا زده شد
  });

  it('transient: هر بار نمونه جدید', () => {
    let counter = 0;
    container.register(
      'transient',
      () => {
        counter += 1;
        return { id: counter };
      },
      false // not singleton
    );
    const a = container.resolve<{ id: number }>('transient');
    const b = container.resolve<{ id: number }>('transient');
    expect(a.id).toBe(1);
    expect(b.id).toBe(2);
    expect(counter).toBe(2);
  });

  it('override برای mock در تست', () => {
    container.register('repo', () => new RealWorkOrderRepo());
    container.override('repo', () => new MockWorkOrderRepo() as any);

    const result = container.resolve<MockWorkOrderRepo>('repo');
    expect(result).toBeInstanceOf(MockWorkOrderRepo);
    expect((result as any).type).toBeUndefined();
  });

  it('reset پاک کردن cache (ولی ثبت‌ها باقی می‌مانند)', () => {
    let counter = 0;
    container.register(
      'service',
      () => {
        counter += 1;
        return { id: counter };
      },
      true
    );
    container.resolve('service');
    container.reset();
    const result = container.resolve<{ id: number }>('service');
    expect(result.id).toBe(2); // factory دوباره صدا زده شد
  });

  it('clear پاک کردن همه', () => {
    container.register('test', () => ({ value: 1 }));
    container.clear();
    expect(container.has('test')).toBe(false);
    expect(() => container.resolve('test')).toThrow();
  });

  it('has بررسی وجود', () => {
    container.register('exists', () => ({}));
    expect(container.has('exists')).toBe(true);
    expect(container.has('not-exists')).toBe(false);
  });

  it('listRegistered لیست نام‌ها', () => {
    container.register('a', () => ({}));
    container.register('b', () => ({}));
    const list = container.listRegistered();
    expect(list).toContain('a');
    expect(list).toContain('b');
  });

  it('resolveAsync برای factory‌های async', async () => {
    container.register('async', async () => {
      await new Promise((r) => setTimeout(r, 10));
      return { value: 'loaded' };
    });
    const result = await container.resolveAsync<{ value: string }>('async');
    expect(result.value).toBe('loaded');
  });

  it('DI_TOKENS مقادیر ثابت دارند', () => {
    expect(DI_TOKENS.WORK_ORDER_REPOSITORY).toBe('workOrderRepository');
    expect(DI_TOKENS.ASSET_REPOSITORY).toBe('assetRepository');
    expect(DI_TOKENS.EVENT_BUS).toBe('eventBus');
  });

  it('bootstrap ثبت همه وابستگی‌ها', async () => {
    const { bootstrapContainer, resetContainer } = await import('../bootstrap');
    resetContainer();
    bootstrapContainer();
    expect(container.has(DI_TOKENS.SYSTEM_LOG)).toBe(true);
    expect(container.has(DI_TOKENS.AUDIT_LOG)).toBe(true);
    expect(container.has(DI_TOKENS.BUSINESS_LOG)).toBe(true);
    expect(container.has(DI_TOKENS.EVENT_BUS)).toBe(true);
    expect(container.has(DI_TOKENS.METADATA_KERNEL)).toBe(true);
    resetContainer();
  });
});
