/**
 * Entity — پایه همه Entity‌های Domain
 *
 * ویژگی Entity (برخلاف ValueObject):
 * - دارای identity (id) است که در طول عمر ثابت می‌ماند
 * - دو Entity با id برابر، یکسان محسوب می‌شوند (حتی اگر فیلدهایشان فرق کند)
 * - mutable است (با احترام به invariantها)
 *
 * این کلاس abstract است و نباید مستقیماً instantiate شود.
 */

export abstract class Entity<TId = string> {
  public readonly id: TId;

  constructor(id: TId) {
    if (id == null || (typeof id === 'string' && id.trim() === '')) {
      throw new Error('Entity id cannot be empty');
    }
    this.id = id;
  }

  /**
   * برابری بر اساس identity.
   * دو Entity از یک نوع با id یکسان، مساوی‌اند.
   */
  equals(other: unknown): boolean {
    if (!(other instanceof Entity)) return false;
    if (this.constructor !== other.constructor) return false;
    return String(this.id) === String(other.id);
  }
}
