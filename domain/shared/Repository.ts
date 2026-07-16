/**
 * Repository — قرارداد ذخیره Aggregate
 *
 * الگوی Repository: یک رابط collection-like برای Aggregate‌ها.
 * پیاده‌سازی واقعی (Supabase/Postgres) در لایه infrastructure قرار می‌گیرد،
 * نه در domain. Domain فقط قرارداد را می‌شناسد.
 *
 * این جداسازی اجازه می‌دهد:
 * - تست Domain بدون DB
 * - تعویض storage بدون تغییر Domain
 */

import { AggregateRoot } from './AggregateRoot';
import { Result } from './Result';

export interface Repository<T extends AggregateRoot> {
  /** بارگذاری aggregate با id — اگر نبود، Result.err */
  findById(id: string): Promise<Result<T>>;

  /** ذخیره aggregate (insert یا update) + انتشار domain events */
  save(aggregate: T): Promise<Result<{ version: number }>>;

  /** حذف — معمولاً soft delete در CMMS */
  delete?(id: string): Promise<Result<void>>;
}

/**
 * UnitOfWork — قرارداد برای transaction چند-repository
 *
 * برای عملیاتی که چند aggregate را تغییر می‌دهند (مثلاً انتقال inventory
 * بین دو انبار)، باید در یک transaction باشند.
 */
export interface UnitOfWork {
  begin(): Promise<void>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
  /** اجرای fn در یک transaction — خودش commit/rollback می‌کند */
  run<T>(fn: () => Promise<Result<T>>): Promise<Result<T>>;
}
