/**
 * AggregateRoot — ریشه هر Aggregate
 *
 * Aggregate: خوشه‌ای از Entity و ValueObject که به‌عنوان یک واحد رفتار می‌کنند.
 * AggregateRoot نقطه ورودی واحد است — هیچ‌کس نباید مستقیماً Entity فرزند را تغییر دهد.
 *
 * مسئولیت‌های AggregateRoot:
 * 1. حفظ invariantها (قوانین تجاری که همیشه باید برقرار باشند)
 * 2. جمع‌آوری Domain Event‌ها
 * 3. ارائه متدهای intentional (به‌جای setter)
 *
 * الگوی درست:
 *   workOrder.assign(userId)      ← intentional
 *   workOrder.setAssignee(userId) ← اشتباه (setter، بدون invariant)
 */

import { Entity } from './Entity';
import { DomainEvent } from './DomainEvent';

export abstract class AggregateRoot<TId = string> extends Entity<TId> {
  /** رویدادهای جمع‌آوری‌شده از آخرین بار ذخیره */
  private _domainEvents: DomainEvent[] = [];

  /** نسخه aggregate برای optimistic concurrency */
  private _version = 0;

  /** لیست فقط‌خواندنی event‌ها */
  get domainEvents(): readonly DomainEvent[] {
    return this._domainEvents;
  }

  get version(): number {
    return this._version;
  }

  /**
   * تنظیم نسخه — فقط زیرکلاس‌ها (مثلاً static fromSnapshot) باید صدا بزنند
   * تا هنگام بازسازی aggregate از snapshot، نسخه را عیناً بازگردانند.
   */
  protected setVersion(version: number): void {
    this._version = version;
  }

  /** افزودن event به صف — فقط زیرکلاس‌ها (متدهای domain) باید صدا بزنند */
  protected raise(event: DomainEvent): void {
    this._domainEvents.push(event);
  }

  /** پاک کردن event‌ها بعد از ذخیره موفق در Repository */
  clearDomainEvents(): void {
    this._domainEvents = [];
  }

  /** افزایش نسخه — Repository بعد از ذخیره صدا می‌زند */
  incrementVersion(): void {
    this._version += 1;
  }

  /**
   * بازسازی aggregate از snapshot — برای بارگذاری از DB.
   * زیرکلاس‌ها این را override می‌کنند تا فیلدهایشان را پر کنند.
   */
  abstract fromSnapshot(snapshot: Readonly<Record<string, unknown>>): void;

  /**
   * تولید snapshot برای ذخیره — زیرکلاس‌ها پیاده می‌کنند.
   */
  abstract toSnapshot(): Readonly<Record<string, unknown>>;
}
