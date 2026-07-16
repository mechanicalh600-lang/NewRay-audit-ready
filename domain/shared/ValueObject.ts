/**
 * ValueObject — پایه Value Object‌ها
 *
 * ویژگی ValueObject (برخلاف Entity):
 * - identity ندارد — فقط با مقدارش شناخته می‌شود
 * - immutable است
 * - دو ValueObject با مقادیر برابر، یکسان محسوب می‌شوند
 *
 * مثال‌ها در CMMS: TrackingCode، Money، TimeSpan، CriticalityScore
 */

export abstract class ValueObject {
  /**
   * برابری ساختاری: مقادیر همه فیلد‌ها برابر باشند.
   * پیاده‌سازی پیش‌فرض با JSON serialization کار می‌کند
   * چون ValueObject باید immutable و serializable باشد.
   */
  equals(other: unknown): boolean {
    if (!(other instanceof ValueObject)) return false;
    if (this.constructor !== other.constructor) return false;
    return JSON.stringify(this.toComparable()) === JSON.stringify((other as ValueObject).toComparable());
  }

  /**
   * نمایش قابل مقایسه — زیرکلاس‌ها می‌توانند override کنند
   * برای performance یا دقت بیشتر.
   */
  protected toComparable(): unknown {
    return this;
  }

  /**
   * snapshot immutable از مقدار — برای ذخیره در DB یا snapshot.
   */
  abstract toSnapshot(): Readonly<Record<string, unknown>>;
}
