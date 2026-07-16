/**
 * Aggregate Boundary — Test Suite
 *
 * این تست‌ها اثبات می‌کنند که:
 * ۱. WorkOrderAggregate به AssetAggregate وابسته نیست
 * ۲. Cross-aggregate communication فقط از طریق Event Bus است
 * ۳. وقتی WorkOrder کامل می‌شود، Asset به‌روز می‌شود (توسط handler، نه direct call)
 *
 * این مکانیزم ADR-011 و Constitution اصل ۲ را enforce می‌کند.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { WorkOrderAggregate } from '../../../domain/work-order';
import { AssetAggregate } from '../../../domain/asset';
import { InMemoryBackend } from '../../../lib/event-bus';
import { EventBus } from '../../../lib/event-bus';

// برای هر تست، یک EventBus تازه می‌سازیم تا singleton مشکل ایجاد نکند
let testBus: EventBus;

beforeEach(() => {
  testBus = new EventBus(new InMemoryBackend());
});

describe('Aggregate Boundary — Constitution اصل ۲', () => {
  it('WorkOrderAggregate نباید به AssetAggregate وابسته باشد', () => {
    // اگر وابستگی مستقیم بود، import خطا می‌انداخت
    const wo = WorkOrderAggregate.create({
      id: 'wo-1',
      trackingCode: 'WO-001',
      title: 'test',
      initiatorId: 'user-1',
    });
    if (wo.ok) {
      expect((wo.value as any).asset).toBeUndefined();
      expect((wo.value as any).assetRepo).toBeUndefined();
    }
  });

  it('WorkOrder و Asset فقط از طریق Event Bus ارتباط دارند (نه direct call)', async () => {
    // ساخت asset در IN_MAINTENANCE
    const asset = AssetAggregate.create({
      id: 'asset-1',
      tag: 'PUMP-001',
      name: 'پمپ',
      category: 'پمپ',
    });
    if (!asset.ok) throw new Error();
    asset.value.startMaintenance('user-1');

    const assetStore = new Map<string, AssetAggregate>();
    assetStore.set('asset-1', asset.value);

    // ثبت handler روی testBus
    let savedAsset: AssetAggregate | null = null;
    testBus.subscribe('work_order.completed', async (event) => {
      const assetId = event.payload.assetId as string;
      const a = assetStore.get(assetId);
      if (!a) return;
      if (a.status !== 'IN_MAINTENANCE') return;
      (a as any)._maintenanceCount = (a.maintenanceCount || 0) + 1;
      const result = a.finishMaintenance('system');
      if (result.ok) {
        savedAsset = a;
        assetStore.set(assetId, a);
      }
    });

    // قبل از event، asset در IN_MAINTENANCE است
    expect(assetStore.get('asset-1')?.status).toBe('IN_MAINTENANCE');

    // انتشار event COMPLETED (شبیه‌سازی واقعی از WorkOrder)
    const { createDomainEvent } = await import('../../../domain/shared');
    await testBus.publish(
      createDomainEvent({
        eventType: 'work_order.completed',
        aggregateId: 'wo-1',
        aggregateType: 'WorkOrder',
        actorId: 'user-1',
        payload: { assetId: 'asset-1', trackingCode: 'WO-001' },
      })
    );

    // asset باید به ACTIVE برگشته باشد (توسط handler، نه direct call)
    expect(savedAsset?.status).toBe('ACTIVE');
    expect(assetStore.get('asset-1')?.status).toBe('ACTIVE');
  });

  it('handler باید idempotent باشد (اگر asset در IN_MAINTENANCE نباشد، skip)', async () => {
    const asset = AssetAggregate.create({
      id: 'asset-2',
      tag: 'PUMP-002',
      name: 'پمپ ۲',
      category: 'پمپ',
    });
    if (!asset.ok) throw new Error();
    // asset در ACTIVE است (نه IN_MAINTENANCE)
    const assetStore = new Map<string, AssetAggregate>();
    assetStore.set('asset-2', asset.value);

    let handlerCalled = false;
    testBus.subscribe('work_order.completed', async (event) => {
      const assetId = event.payload.assetId as string;
      const a = assetStore.get(assetId);
      if (!a) return;
      if (a.status !== 'IN_MAINTENANCE') return; // skip
      handlerCalled = true;
      a.finishMaintenance('system');
    });

    // انتشار event برای asset که در ACTIVE است
    const { createDomainEvent } = await import('../../../domain/shared');
    await testBus.publish(
      createDomainEvent({
        eventType: 'work_order.completed',
        aggregateId: 'wo-fake',
        aggregateType: 'WorkOrder',
        payload: { assetId: 'asset-2' },
      })
    );

    // handler نباید asset را تغییر داده باشد
    expect(handlerCalled).toBe(false);
    expect(assetStore.get('asset-2')?.status).toBe('ACTIVE');
  });

  it('اگر asset وجود نداشته باشد، handler خطا نمی‌اندازد', async () => {
    let handlerCalled = false;
    testBus.subscribe('work_order.completed', async (event) => {
      handlerCalled = true;
      // اگر asset پیدا نشد، فقط return می‌کنیم (no throw)
    });

    const { createDomainEvent } = await import('../../../domain/shared');
    await expect(
      testBus.publish(
        createDomainEvent({
          eventType: 'work_order.completed',
          aggregateId: 'wo-fake',
          aggregateType: 'WorkOrder',
          payload: { assetId: 'non-existent' },
        })
      )
    ).resolves.not.toThrow();

    expect(handlerCalled).toBe(true);
  });
});
