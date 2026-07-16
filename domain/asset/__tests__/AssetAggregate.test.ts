/**
 * Asset Aggregate — Test Suite
 *
 * این تست‌ها اثبات می‌کنند که State Machine Engine عمومی است:
 * همان پرایمیو برای Asset هم کار می‌کند که برای WorkOrder.
 */

import { describe, it, expect } from 'vitest';
import { AssetAggregate, ASSET_TRIGGERS } from '../AssetAggregate';

const ACTOR = 'user-1';

function createActiveAsset(): AssetAggregate {
  const result = AssetAggregate.create({
    id: 'asset-1',
    tag: 'PUMP-001',
    name: 'پمپ آب',
    category: 'پمپ',
  });
  if (!result.ok) throw new Error('create failed');
  return result.value;
}

describe('AssetAggregate — DDD با State Machine (اثبات عمومی بودن موتور)', () => {
  it('ساخت Asset در وضعیت ACTIVE', () => {
    const asset = createActiveAsset();
    expect(asset.status).toBe('ACTIVE');
    expect(asset.isOperational).toBe(true);
  });

  it('رد ساخت با tag خالی', () => {
    const result = AssetAggregate.create({
      id: 'asset-1',
      tag: '',
      name: 'test',
      category: 'cat',
    });
    expect(result.ok).toBe(false);
    expect(result.error.kind).toBe('INVARIANT_VIOLATION');
  });

  it('ACTIVE → IN_MAINTENANCE → ACTIVE (چرخه نگهداری)', () => {
    const asset = createActiveAsset();
    expect(asset.startMaintenance(ACTOR).ok).toBe(true);
    expect(asset.status).toBe('IN_MAINTENANCE');

    // بدون گزارش نگهداری نمی‌تواند تمام شود
    const failFinish = asset.finishMaintenance(ACTOR);
    expect(failFinish.ok).toBe(false);

    // با فرض گزارش (در عمل از سمت WorkOrder ست می‌شود)
    (asset as any)._maintenanceCount = 1;
    expect(asset.finishMaintenance(ACTOR).ok).toBe(true);
    expect(asset.status).toBe('ACTIVE');
    expect(asset.maintenanceCount).toBe(2);
  });

  it('🚫 IN_MAINTENANCE نمی‌تواند مستقیم DISPOSED شود', () => {
    const asset = createActiveAsset();
    asset.startMaintenance(ACTOR);
    const result = asset.dispose(ACTOR);
    expect(result.ok).toBe(false);
    expect(asset.status).toBe('IN_MAINTENANCE');
  });

  it('🚫 DECOMMISSION با دستور کار فعال رد می‌شود', () => {
    const asset = createActiveAsset();
    asset.setActiveWorkOrders(true);
    const result = asset.decommission(ACTOR);
    expect(result.ok).toBe(false);
    expect(result.error.kind).toBe('INVALID_TRANSITION');
  });

  it('🚫 DISPOSE با مجوز فعال رد می‌شود', () => {
    const asset = createActiveAsset();
    asset.setActivePermits(true);
    const result = asset.dispose(ACTOR);
    expect(result.ok).toBe(false);
  });

  it('DECOMMISSION → DISPOSE مسیر صحیح مستهلک‌سازی', () => {
    const asset = createActiveAsset();
    expect(asset.decommission(ACTOR).ok).toBe(true);
    expect(asset.status).toBe('DECOMMISSIONED');
    expect(asset.dispose(ACTOR).ok).toBe(true);
    expect(asset.status).toBe('DISPOSED');
  });

  it('🚫 DISPOSED پایانی است — هیچ transition‌ای نمی‌پذیرد', () => {
    const asset = createActiveAsset();
    asset.decommission(ACTOR);
    asset.dispose(ACTOR);
    expect(asset.status).toBe('DISPOSED');

    const result = asset.startMaintenance(ACTOR);
    expect(result.ok).toBe(false);
  });

  it('availableActions برای ACTIVE شامل start_maintenance و decommission', () => {
    const asset = createActiveAsset();
    const actions = asset.availableActions();
    expect(actions).toContain(ASSET_TRIGGERS.START_MAINTENANCE);
    expect(actions).toContain(ASSET_TRIGGERS.DECOMMISSION);
    expect(actions).toContain(ASSET_TRIGGERS.DISPOSE);
  });

  it('availableActions برای DISPOSED خالی', () => {
    const asset = createActiveAsset();
    asset.decommission(ACTOR);
    asset.dispose(ACTOR);
    expect(asset.availableActions()).toHaveLength(0);
  });

  it('snapshot round-trip', () => {
    const asset = createActiveAsset();
    asset.startMaintenance(ACTOR);
    const snapshot = asset.toSnapshot();
    expect(snapshot.status).toBe('IN_MAINTENANCE');

    const restored = AssetAggregate.fromSnapshot(snapshot as any);
    expect(restored.status).toBe('IN_MAINTENANCE');
    expect(restored.tag).toBe('PUMP-001');
  });

  it('domain events منتشر می‌شوند', () => {
    const asset = createActiveAsset();
    asset.startMaintenance(ACTOR);
    const eventTypes = asset.domainEvents.map((e) => e.eventType);
    expect(eventTypes).toContain('asset.created');
    expect(eventTypes).toContain('asset.start_maintenance');
  });
});
