/**
 * Event Bus — Test Suite
 *
 * پوشش:
 * - InMemoryBackend publish/subscribe
 * - wildcard handler
 * - PersistentBackend (با fetch mock)
 * - MultiBackend
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { InMemoryBackend, PersistentBackend, MultiBackend } from '../EventBusBackend';
import { EventBus } from '../EventBus';
import { createDomainEvent } from '../../../domain/shared';

const makeEvent = (eventType: string = 'test.event') =>
  createDomainEvent({
    eventType,
    aggregateId: 'agg-1',
    aggregateType: 'Test',
    payload: { foo: 'bar' },
  });

describe('InMemoryBackend', () => {
  it('subscribe و publish', async () => {
    const backend = new InMemoryBackend();
    const handler = vi.fn();
    backend.subscribe('test.event', handler);

    const event = makeEvent();
    await backend.publish(event);

    expect(handler).toHaveBeenCalledWith(event);
  });

  it('چند handler برای یک event', async () => {
    const backend = new InMemoryBackend();
    const h1 = vi.fn();
    const h2 = vi.fn();
    backend.subscribe('test.event', h1);
    backend.subscribe('test.event', h2);

    await backend.publish(makeEvent());

    expect(h1).toHaveBeenCalled();
    expect(h2).toHaveBeenCalled();
  });

  it('unsubscribe با تابع برگشتی', async () => {
    const backend = new InMemoryBackend();
    const handler = vi.fn();
    const unsub = backend.subscribe('test.event', handler);
    unsub();

    await backend.publish(makeEvent());

    expect(handler).not.toHaveBeenCalled();
  });

  it('handler خطا نمی‌اندازد اگر یک handler fail شود', async () => {
    const backend = new InMemoryBackend();
    const badHandler = () => { throw new Error('boom'); };
    const goodHandler = vi.fn();
    backend.subscribe('test.event', badHandler);
    backend.subscribe('test.event', goodHandler);

    await backend.publish(makeEvent());

    expect(goodHandler).toHaveBeenCalled();
  });

  it('log نگه‌داری می‌شود', async () => {
    const backend = new InMemoryBackend();
    await backend.publish(makeEvent('e1'));
    await backend.publish(makeEvent('e2'));
    expect(backend.getLog()).toHaveLength(2);
    expect(backend.getLog()[0].eventType).toBe('e2'); // آخرین اول
  });

  it('clear همه را پاک می‌کند', async () => {
    const backend = new InMemoryBackend();
    backend.subscribe('e', vi.fn());
    await backend.publish(makeEvent());
    backend.clear();
    expect(backend.getLog()).toHaveLength(0);
  });
});

describe('PersistentBackend', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('در محیط بدون fetch فقط local handlers اجرا می‌شوند', async () => {
    vi.stubGlobal('fetch', undefined);
    const backend = new PersistentBackend();
    const handler = vi.fn();
    backend.subscribe('test.event', handler);

    await backend.publish(makeEvent());

    expect(handler).toHaveBeenCalled();
  });

  it('با fetch موجود، به API هم می‌نویسد', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('window', { __API_PORT: '3001' });

    const backend = new PersistentBackend();
    const handler = vi.fn();
    backend.subscribe('test.event', handler);

    await backend.publish(makeEvent());

    expect(handler).toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalled();
    const call = fetchMock.mock.calls[0];
    expect(call[0]).toContain('/api/domain-events');
    expect(call[0]).toContain('XTransformPort=3001');
  });

  it('اگر fetch fail شود، local handlers همچنان اجرا شده‌اند', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('network'));
    vi.stubGlobal('fetch', fetchMock);

    const backend = new PersistentBackend();
    const handler = vi.fn();
    backend.subscribe('test.event', handler);

    await backend.publish(makeEvent());

    expect(handler).toHaveBeenCalled();
  });
});

describe('MultiBackend', () => {
  it('همزمان به چند backend می‌نویسد', async () => {
    const b1 = new InMemoryBackend();
    const b2 = new InMemoryBackend();
    const multi = new MultiBackend([b1, b2]);

    const h1 = vi.fn();
    const h2 = vi.fn();
    b1.subscribe('e', h1);
    b2.subscribe('e', h2);

    await multi.publish(makeEvent('e'));

    expect(h1).toHaveBeenCalled();
    expect(h2).toHaveBeenCalled();
  });

  it('اگر یک backend خطا دهد، بقیه اجرا می‌شوند', async () => {
    const badBackend = {
      publish: () => Promise.reject(new Error('boom')),
      subscribe: () => () => {},
    };
    const goodBackend = new InMemoryBackend();
    const handler = vi.fn();
    goodBackend.subscribe('e', handler);
    const multi = new MultiBackend([badBackend, goodBackend]);

    await multi.publish(makeEvent('e'));

    expect(handler).toHaveBeenCalled();
  });
});

describe('EventBus (singleton)', () => {
  it('getInstance singleton برمی‌گرداند', () => {
    const a = EventBus.getInstance();
    const b = EventBus.getInstance();
    expect(a).toBe(b);
  });

  it('publish و subscribe کار می‌کنند', async () => {
    const bus = new EventBus(new InMemoryBackend());
    const handler = vi.fn();
    bus.subscribe('test.event', handler);

    const event = makeEvent();
    await bus.publish(event);

    expect(handler).toHaveBeenCalledWith(event);
  });

  it('setBackend تعویض backend', async () => {
    const bus = new EventBus(new InMemoryBackend());
    const newBackend = new InMemoryBackend();
    const handler = vi.fn();
    newBackend.subscribe('e', handler);
    bus.setBackend(newBackend);

    await bus.publish(makeEvent('e'));

    expect(handler).toHaveBeenCalled();
  });
});
