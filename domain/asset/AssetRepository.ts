/**
 * Asset Repository Interface
 *
 * قرارداد Domain برای ذخیره AssetAggregate.
 * پیاده‌سازی در infra/repositories/asset-repository.ts
 */

import { AssetAggregate, AssetSnapshot } from './AssetAggregate';
import { Result } from '../shared';
import { Repository } from '../shared/Repository';

export interface AssetQueryFilters {
  status?: string;
  category?: string;
  location?: string;
  tag?: string;
  search?: string;
}

export interface AssetListResult {
  items: AssetSnapshot[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AssetRepository extends Repository<AssetAggregate> {
  findById(id: string): Promise<Result<AssetAggregate>>;
  save(aggregate: AssetAggregate): Promise<Result<{ version: number }>>;

  /** یافتن با tag (unique) */
  findByTag(tag: string): Promise<Result<AssetAggregate>>;

  /** جستجوی پیشرفته */
  search(filters: AssetQueryFilters, page: number, pageSize: number): Promise<Result<AssetListResult>>;

  /** شمارش asset‌های فعال */
  countActive(): Promise<number>;

  /** نرمی‌حذف */
  softDelete(id: string, actorId: string): Promise<Result<void>>;
}
