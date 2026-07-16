/**
 * Asset Maintenance Handler — Cross-Aggregate Event Handler
 *
 * این فایل قلب الگوی Aggregate Boundary (ADR-011) است.
 *
 * وقتی WorkOrder کامل می‌شود، این handler به event گوش می‌دهد
 * و Asset را به‌روز می‌کند — **نه به‌صورت مستقیم از WorkOrder**.
 *
 * این یعنی:
 * - WorkOrderAggregate به AssetAggregate وابسته نیست
 * - AssetAggregate به WorkOrderAggregate وابسته نیست
 * - فقط از طریق Event Bus ارتباط دارند
 *
 * جریان:
 *   WorkOrder.complete()
 *     → raise WorkOrderCompleted { assetId, ... }
 *       → Event Bus
 *         → THIS handler
 *           → asset.finishMaintenance('system')
 *             → assetRepo.save(asset)
 */

import { eventBus } from '../../lib/event-bus';
import { AssetRepository } from '../../domain/asset/AssetRepository';
import { WORK_ORDER_EVENT_TYPES } from '../../domain/work-order/events';
import { systemLog, businessLog } from '../../lib/logging';

let registered = false;

export function registerAssetMaintenanceHandler(assetRepo: AssetRepository): () => void {
  if (registered) {
    console.warn('[AssetMaintenanceHandler] قبلاً ثبت شده.');
    return () => {};
  }
  registered = true;

  // وقتی WorkOrder کامل می‌شود، Asset را از حالت IN_MAINTENANCE به ACTIVE برگردان
  const unsubscribeCompleted = eventBus.subscribe(
    WORK_ORDER_EVENT_TYPES.COMPLETED,
    async (event) => {
      const assetId = event.payload.assetId as string | undefined;
      if (!assetId) return;

      systemLog.info('WorkOrderCompleted → updating Asset', {
        workOrderId: event.aggregateId,
        assetId,
        eventId: event.eventId,
      });

      try {
        const result = await assetRepo.findById(assetId);
        if (!result.ok) {
          systemLog.warn(`Asset ${assetId} not found for maintenance completion`, {
            workOrderId: event.aggregateId,
          });
          return;
        }

        const asset = result.value;
        if (asset.status !== 'IN_MAINTENANCE') {
          // Asset در حال نگهداری نبوده — skip (idempotency)
          systemLog.debug(`Asset ${assetId} not in maintenance — skipping`, {
            currentStatus: asset.status,
          });
          return;
        }

        // فرض: maintenanceCount از سمت WorkOrder‌ها ست شده
        // در عمل، باید یک service این را محاسبه کند
        (asset as any)._maintenanceCount = (asset.maintenanceCount || 0) + 1;

        const markResult = asset.finishMaintenance('system');
        if (!markResult.ok) {
          systemLog.warn(`Cannot mark asset maintenance done: ${markResult.error.message}`, {
            assetId,
            status: asset.status,
          });
          return;
        }

        const saveResult = await assetRepo.save(asset);
        if (!saveResult.ok) {
          systemLog.error(`Failed to save asset after maintenance: ${saveResult.error.message}`, {
            assetId,
          });
          return;
        }

        businessLog.record({
          eventType: 'asset.maintenance_completed_by_work_order',
          aggregateType: 'Asset',
          aggregateId: assetId,
          actorId: 'system',
          payload: {
            workOrderId: event.aggregateId,
            trackingCode: event.payload.trackingCode,
          },
        });
      } catch (e) {
        systemLog.error('AssetMaintenanceHandler error', {
          error: (e as Error).message,
          assetId,
          eventId: event.eventId,
        });
      }
    }
  );

  // وقتی WorkOrder شروع می‌شود (به IN_PROGRESS)، Asset را به IN_MAINTENANCE ببر
  const unsubscribeStarted = eventBus.subscribe(
    WORK_ORDER_EVENT_TYPES.STARTED,
    async (event) => {
      const assetId = event.payload.assetId as string | undefined;
      if (!assetId) return;

      try {
        const result = await assetRepo.findById(assetId);
        if (!result.ok) return;

        const asset = result.value;
        if (asset.status === 'ACTIVE') {
          const startResult = asset.startMaintenance('system');
          if (startResult.ok) {
            await assetRepo.save(asset);
            businessLog.record({
              eventType: 'asset.maintenance_started_by_work_order',
              aggregateType: 'Asset',
              aggregateId: assetId,
              actorId: 'system',
              payload: { workOrderId: event.aggregateId },
            });
          }
        }
      } catch (e) {
        systemLog.error('AssetMaintenanceHandler (started) error', {
          error: (e as Error).message,
          assetId,
        });
      }
    }
  );

  // برگرداندن unsubscriber برای تست
  return () => {
    unsubscribeCompleted();
    unsubscribeStarted();
    registered = false;
  };
}
