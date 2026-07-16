/**
 * PostgresWorkOrderRepository — پیاده‌سازی Repository با PostgreSQL
 *
 * این فایل در لایه Infrastructure است (نه Domain).
 * از apiClient (Supabase-compatible) برای دسترسی به DB استفاده می‌کند.
 *
 * مسئولیت‌ها:
 * 1. تبدیل snapshot به DB row و برعکس
 * 2. ذخیره aggregate + انتشار domain events
 * 3. بارگذاری aggregate از DB
 * 4. جستجوی پیشرفته
 *
 * عمداً به Domain وابسته نیست (فقط به interface).
 */

import { api } from '../../apiClient';
import { WorkOrderAggregate, WorkOrderSnapshot, WorkOrderState } from '../../domain/work-order';
import { WorkOrderRepository, WorkOrderQueryFilters, WorkOrderListResult } from '../../domain/work-order/WorkOrderRepository';
import { Result, ok, err, notFound } from '../../domain/shared';
import { buildWorkOrderAggregateFromDbRow } from '../../services/workOrderDomainBridge';
import { eventBus } from '../../lib/event-bus';

const TABLE = 'work_orders';

function snapshotToRow(snap: WorkOrderSnapshot): Record<string, unknown> {
  return {
    id: snap.id,
    tracking_code: snap.trackingCode,
    title: snap.title,
    description: snap.description,
    asset_id: snap.assetId,
    assignee_id: snap.assigneeId,
    initiator_id: snap.initiatorId,
    status: snap.status,
    priority: snap.priority,
    labor_hours: snap.laborHours,
    labor_cost: snap.laborCost,
    parts_cost: snap.partsCost,
    total_cost: snap.totalCost,
    has_failure_report: snap.hasFailureReport,
    closed_by_id: snap.closedById,
    version: snap.version,
    // created_at و updated_at توسط DB مدیریت می‌شوند
  };
}

export class PostgresWorkOrderRepository implements WorkOrderRepository {
  async findById(id: string): Promise<Result<WorkOrderAggregate>> {
    try {
      const { data, error } = await api.from(TABLE).select('*').eq('id', id).single();
      if (error || !data) {
        return err(notFound('WorkOrder', id));
      }
      const aggregate = buildWorkOrderAggregateFromDbRow(data as any);
      return ok(aggregate);
    } catch (e) {
      return err(notFound('WorkOrder', id));
    }
  }

  async findByTrackingCode(trackingCode: string): Promise<Result<WorkOrderAggregate>> {
    try {
      const { data, error } = await api
        .from(TABLE)
        .select('*')
        .eq('tracking_code', trackingCode)
        .single();
      if (error || !data) {
        return err(notFound('WorkOrder', trackingCode));
      }
      return ok(buildWorkOrderAggregateFromDbRow(data as any));
    } catch {
      return err(notFound('WorkOrder', trackingCode));
    }
  }

  async save(aggregate: WorkOrderAggregate): Promise<Result<{ version: number }>> {
    try {
      const snapshot = aggregate.toSnapshot();
      const row = snapshotToRow(snapshot);

      // optimistic concurrency: اگر version > 0، update؛ در غیر صورت insert
      if (aggregate.version === 0) {
        const { error } = await api.from(TABLE).insert([row]);
        if (error) {
          return err({ kind: 'CONFLICT', message: error.message });
        }
      } else {
        const { error } = await api
          .from(TABLE)
          .update(row)
          .eq('id', aggregate.id)
          .eq('version', aggregate.version); // optimistic lock
        if (error) {
          return err({ kind: 'CONFLICT', message: 'نسخه تغییر کرده — concurrent modification.' });
        }
      }

      // انتشار domain events به Event Bus
      for (const event of aggregate.domainEvents) {
        await eventBus.publish(event);
      }
      aggregate.clearDomainEvents();
      aggregate.incrementVersion();

      return ok({ version: aggregate.version });
    } catch (e) {
      return err({ kind: 'CONFLICT', message: (e as Error).message });
    }
  }

  async search(
    filters: WorkOrderQueryFilters,
    page: number = 1,
    pageSize: number = 20
  ): Promise<Result<WorkOrderListResult>> {
    try {
      let query = api.from(TABLE).select('*', { count: 'exact' });

      if (filters.status) query = query.eq('status', filters.status);
      if (filters.assetId) query = query.eq('asset_id', filters.assetId);
      if (filters.assigneeId) query = query.eq('assignee_id', filters.assigneeId);
      if (filters.initiatorId) query = query.eq('initiator_id', filters.initiatorId);
      if (filters.trackingCode) query = query.eq('tracking_code', filters.trackingCode);
      if (filters.dateFrom) query = query.gte('created_at', filters.dateFrom);
      if (filters.dateTo) query = query.lte('created_at', filters.dateTo);

      const offset = (page - 1) * pageSize;
      query = query.range(offset, offset + pageSize - 1).order('created_at', { ascending: false });

      const { data, error, count } = await query;
      if (error) {
        return err({ kind: 'CONFLICT', message: error.message });
      }

      const items = (data || []).map((row) =>
        buildWorkOrderAggregateFromDbRow(row as any).toSnapshot()
      );

      return ok({
        items,
        total: count || 0,
        page,
        pageSize,
      });
    } catch (e) {
      return err({ kind: 'CONFLICT', message: (e as Error).message });
    }
  }

  async countActiveForAsset(assetId: string): Promise<number> {
    try {
      const { count, error } = await api
        .from(TABLE)
        .select('*', { count: 'exact', head: true })
        .eq('asset_id', assetId)
        .in('status', ['DRAFT', 'SUBMITTED', 'APPROVED', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD']);
      if (error) return 0;
      return count || 0;
    } catch {
      return 0;
    }
  }

  async softDelete(id: string, actorId: string): Promise<Result<void>> {
    try {
      const { error } = await api
        .from(TABLE)
        .update({ deleted_at: new Date().toISOString(), deleted_by: actorId })
        .eq('id', id);
      if (error) {
        return err({ kind: 'CONFLICT', message: error.message });
      }
      return ok(undefined);
    } catch (e) {
      return err({ kind: 'CONFLICT', message: (e as Error).message });
    }
  }
}
