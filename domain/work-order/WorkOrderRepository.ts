/**
 * Work Order Repository Interface
 *
 * طبق اصل ۴ Constitution: Business Ruleها در Domain.
 * Repository Interface در Domain تعریف می‌شود (قرارداد).
 * پیاده‌سازی واقعی (PostgreSQL) در Infrastructure قرار دارد.
 *
 * این جداسازی (Dependency Inversion) اجازه می‌دهد:
 * - Domain بدون DB قابل تست باشد
 * - تعویض storage بدون تغییر Domain
 * - Mock کردن در تست آسان
 */

import { WorkOrderAggregate, WorkOrderSnapshot } from './WorkOrderAggregate';
import { Result } from '../shared';
import { Repository } from '../shared/Repository';

export interface WorkOrderQueryFilters {
  status?: string;
  assetId?: string;
  assigneeId?: string;
  initiatorId?: string;
  trackingCode?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface WorkOrderListResult {
  items: WorkOrderSnapshot[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * Repository Interface — قرارداد Domain
 *
 * پیاده‌سازی در infra/repositories/work-order-repository.ts
 */
export interface WorkOrderRepository extends Repository<WorkOrderAggregate> {
  /** بارگذاری با id */
  findById(id: string): Promise<Result<WorkOrderAggregate>>;

  /** ذخیره (insert یا update) + انتشار domain events */
  save(aggregate: WorkOrderAggregate): Promise<Result<{ version: number }>>;

  /** بارگذاری با tracking code (unique) */
  findByTrackingCode(trackingCode: string): Promise<Result<WorkOrderAggregate>>;

  /** جستجوی پیشرفته با pagination */
  search(filters: WorkOrderQueryFilters, page: number, pageSize: number): Promise<Result<WorkOrderListResult>>;

  /** شمارش WO‌های فعال برای یک asset (برای Asset aggregate guard) */
  countActiveForAsset(assetId: string): Promise<number>;

  /** نرمی‌حذف (soft delete) */
  softDelete(id: string, actorId: string): Promise<Result<void>>;
}
