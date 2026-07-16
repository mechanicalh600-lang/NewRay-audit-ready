/**
 * PostgresAssetRepository — پیاده‌سازی Asset Repository با PostgreSQL
 */

import { api } from '../../apiClient';
import { AssetAggregate, AssetSnapshot, AssetState } from '../../domain/asset';
import { AssetRepository, AssetQueryFilters, AssetListResult } from '../../domain/asset/AssetRepository';
import { Result, ok, err, notFound } from '../../domain/shared';
import { eventBus } from '../../lib/event-bus';

const TABLE = 'assets';

function snapshotToRow(snap: AssetSnapshot): Record<string, unknown> {
  return {
    id: snap.id,
    tag: snap.tag,
    name: snap.name,
    category: snap.category,
    location: snap.location,
    status: snap.status,
    has_active_work_orders: snap.hasActiveWorkOrders,
    has_active_permits: snap.hasActivePermits,
    maintenance_count: snap.maintenanceCount,
    version: snap.version,
  };
}

function rowToAggregate(row: Record<string, unknown>): AssetAggregate {
  return AssetAggregate.fromSnapshot({
    id: String(row.id),
    tag: String(row.tag || ''),
    name: String(row.name || ''),
    category: String(row.category || ''),
    location: (row.location as string) || null,
    status: String(row.status || 'ACTIVE') as AssetState,
    hasActiveWorkOrders: Boolean(row.has_active_work_orders),
    hasActivePermits: Boolean(row.has_active_permits),
    maintenanceCount: Number(row.maintenance_count || 0),
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
    version: Number(row.version || 0),
  });
}

export class PostgresAssetRepository implements AssetRepository {
  async findById(id: string): Promise<Result<AssetAggregate>> {
    try {
      const { data, error } = await api.from(TABLE).select('*').eq('id', id).single();
      if (error || !data) {
        return err(notFound('Asset', id));
      }
      return ok(rowToAggregate(data as Record<string, unknown>));
    } catch {
      return err(notFound('Asset', id));
    }
  }

  async findByTag(tag: string): Promise<Result<AssetAggregate>> {
    try {
      const { data, error } = await api.from(TABLE).select('*').eq('tag', tag).single();
      if (error || !data) {
        return err(notFound('Asset', tag));
      }
      return ok(rowToAggregate(data as Record<string, unknown>));
    } catch {
      return err(notFound('Asset', tag));
    }
  }

  async save(aggregate: AssetAggregate): Promise<Result<{ version: number }>> {
    try {
      const snapshot = aggregate.toSnapshot();
      const row = snapshotToRow(snapshot);

      if (aggregate.version === 0) {
        const { error } = await api.from(TABLE).insert([row]);
        if (error) return err({ kind: 'CONFLICT', message: error.message });
      } else {
        const { error } = await api
          .from(TABLE)
          .update(row)
          .eq('id', aggregate.id)
          .eq('version', aggregate.version);
        if (error) return err({ kind: 'CONFLICT', message: 'نسخه تغییر کرده.' });
      }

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
    filters: AssetQueryFilters,
    page: number = 1,
    pageSize: number = 20
  ): Promise<Result<AssetListResult>> {
    try {
      let query = api.from(TABLE).select('*', { count: 'exact' });

      if (filters.status) query = query.eq('status', filters.status);
      if (filters.category) query = query.eq('category', filters.category);
      if (filters.location) query = query.eq('location', filters.location);
      if (filters.tag) query = query.eq('tag', filters.tag);
      if (filters.search) {
        query = query.or(`name.ilike.%${filters.search}%,tag.ilike.%${filters.search}%`);
      }

      const offset = (page - 1) * pageSize;
      query = query.range(offset, offset + pageSize - 1).order('created_at', { ascending: false });

      const { data, error, count } = await query;
      if (error) return err({ kind: 'CONFLICT', message: error.message });

      const items = (data || []).map((row) =>
        rowToAggregate(row as Record<string, unknown>).toSnapshot()
      );

      return ok({ items, total: count || 0, page, pageSize });
    } catch (e) {
      return err({ kind: 'CONFLICT', message: (e as Error).message });
    }
  }

  async countActive(): Promise<number> {
    try {
      const { count, error } = await api
        .from(TABLE)
        .select('*', { count: 'exact', head: true })
        .in('status', ['ACTIVE', 'IN_MAINTENANCE']);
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
      if (error) return err({ kind: 'CONFLICT', message: error.message });
      return ok(undefined);
    } catch (e) {
      return err({ kind: 'CONFLICT', message: (e as Error).message });
    }
  }
}
