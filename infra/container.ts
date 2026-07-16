/**
 * Dependency Injection Container
 *
 * پاسخ به نقد CTO: «Dependency Injection اصلاً مطرح نشده. اگر همه چیز new کند، بعداً تست سخت می‌شود.»
 *
 * این یک Container ساده است (نه یک framework).
 * فقط سه قابلیت:
 * 1. register(name, factory) — ثبت یک وابستگی
 * 2. resolve(name) — گرفتن نمونه (singleton یا transient)
 * 3. override(name, factory) — برای تست (mock)
 *
 * چرا ساده؟ چون در این مرحله، نیاز به framework سنگین مثل InversifyJS نیست.
 * این Container با TypeScript generics کاملاً type-safe است.
 *
 * الگوی استفاده:
 *   container.register('workOrderRepo', () => new PostgresWorkOrderRepository());
 *   const repo = container.resolve<WorkOrderRepository>('workOrderRepo');
 *
 *   در تست:
 *   container.override('workOrderRepo', () => new MockWorkOrderRepository());
 */

type Factory<T> = () => T | Promise<T>;

interface ContainerEntry<T> {
  factory: Factory<T>;
  singleton: boolean;
  instance?: T;
  isOverride: boolean;
}

class DIContainer {
  private entries: Map<string, ContainerEntry<any>> = new Map();

  /**
   * ثبت یک وابستگی.
   * @param name نام یکتا (مثلاً 'workOrderRepo')
   * @param factory تابعی که نمونه می‌سازد
   * @param singleton اگر true، فقط یک نمونه ساخته می‌شود (پیش‌فرض: true)
   */
  register<T>(name: string, factory: Factory<T>, singleton: boolean = true): void {
    if (this.entries.has(name) && !this.entries.get(name)!.isOverride) {
      // در محیط توسعه، هشدار بده
      console.warn(`[DI] '${name}' قبلاً ثبت شده — بازنویسی شد.`);
    }
    this.entries.set(name, { factory, singleton, isOverride: false });
  }

  /**
   * گرفتن نمونه.
   * اگر singleton باشد، نمونه cache می‌شود.
   */
  resolve<T>(name: string): T {
    const entry = this.entries.get(name);
    if (!entry) {
      throw new Error(`[DI] '${name}' ثبت نشده. ابتدا container.register کنید.`);
    }
    if (entry.singleton && entry.instance !== undefined) {
      return entry.instance as T;
    }
    const instance = entry.factory() as T;
    if (entry.singleton) {
      entry.instance = instance;
    }
    return instance;
  }

  /**
   * نسخه async resolve — برای factory‌هایی که Promise برمی‌گردانند.
   */
  async resolveAsync<T>(name: string): Promise<T> {
    const entry = this.entries.get(name);
    if (!entry) {
      throw new Error(`[DI] '${name}' ثبت نشده.`);
    }
    if (entry.singleton && entry.instance !== undefined) {
      return entry.instance as T;
    }
    const instance = await entry.factory() as T;
    if (entry.singleton) {
      entry.instance = instance;
    }
    return instance;
  }

  /**
   * Override برای تست.
   * این متد فقط در محیط test باید صدا زده شود.
   * نمونه‌های cached پاک می‌شوند.
   */
  override<T>(name: string, factory: Factory<T>): void {
    this.entries.set(name, { factory, singleton: true, isOverride: true });
  }

  /**
   * پاک کردن cache (برای تست).
   * وابستگی‌های ثبت‌شده باقی می‌مانند، ولی instance‌ها پاک می‌شوند.
   */
  reset(): void {
    for (const entry of this.entries.values()) {
      entry.instance = undefined;
    }
  }

  /**
   * پاک کردن همه (برای تست کامل).
   */
  clear(): void {
    this.entries.clear();
  }

  /**
   * لیست نام‌های ثبت‌شده (برای debug).
   */
  listRegistered(): string[] {
    return Array.from(this.entries.keys());
  }

  /**
   * آیا نام ثبت شده؟
   */
  has(name: string): boolean {
    return this.entries.has(name);
  }
}

// ===== Singleton =====
export const container = new DIContainer();

// ===== Token‌های تایپ‌امن (برای جلوگیری از typo) =====
export const DI_TOKENS = {
  WORK_ORDER_REPOSITORY: 'workOrderRepository',
  ASSET_REPOSITORY: 'assetRepository',
  EVENT_BUS: 'eventBus',
  METADATA_KERNEL: 'metadataKernel',
  SYSTEM_LOG: 'systemLog',
  AUDIT_LOG: 'auditLog',
  BUSINESS_LOG: 'businessLog',
  UNIT_OF_WORK: 'unitOfWork',
} as const;

export type DiToken = (typeof DI_TOKENS)[keyof typeof DI_TOKENS];

export default container;
