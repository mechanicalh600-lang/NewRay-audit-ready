/**
 * Container Bootstrap — ثبت وابستگی‌های پیش‌فرض
 *
 * این فایل در application startup صدا زده می‌شود (یک بار).
 * تمام repository‌ها، service‌ها و موتورها را ثبت می‌کند.
 *
 * ترتیب ثبت مهم است:
 * 1. ابتدا Logging (چون بقیه به آن وابسته‌اند)
 * 2. سپس Event Bus
 * 3. سپس Metadata Kernel
 * 4. در نهایت Repository‌ها (به‌صورت lazy)
 *
 * Repository‌ها به‌صورت lazy register می‌شوند چون وابستگی‌های DB دارند
 * و در محیط تست نباید import شوند.
 */

import { container, DI_TOKENS } from './container';
import { systemLog, auditLog, businessLog } from '../lib/logging';
import { eventBus } from '../lib/event-bus';
import { MetadataKernel, BaseSchemaValidator } from '../lib/metadata-kernel';

let bootstrapped = false;

export function bootstrapContainer(): void {
  if (bootstrapped) {
    console.warn('[DI] Container قبلاً bootstrap شده — صرف‌نظر.');
    return;
  }
  bootstrapped = true;

  // ===== Logging =====
  container.register(DI_TOKENS.SYSTEM_LOG, () => systemLog);
  container.register(DI_TOKENS.AUDIT_LOG, () => auditLog);
  container.register(DI_TOKENS.BUSINESS_LOG, () => businessLog);

  // ===== Event Bus =====
  container.register(DI_TOKENS.EVENT_BUS, () => eventBus);

  // ===== Metadata Kernel =====
  container.register(DI_TOKENS.METADATA_KERNEL, () => {
    return new MetadataKernel(new BaseSchemaValidator());
  });

  // ===== Repositories (lazy register با dynamic import) =====
  // این‌ها فقط وقتی resolve شوند، import می‌شوند (برای جلوگیری از import DB در تست)
  container.register(DI_TOKENS.WORK_ORDER_REPOSITORY, async () => {
    const { PostgresWorkOrderRepository } = await import('./repositories/postgres-work-order-repository');
    return new PostgresWorkOrderRepository();
  });

  container.register(DI_TOKENS.ASSET_REPOSITORY, async () => {
    const { PostgresAssetRepository } = await import('./repositories/postgres-asset-repository');
    return new PostgresAssetRepository();
  });

  systemLog.info('DI Container bootstrapped', {
    registered: container.listRegistered(),
  });
}

/**
 * Reset برای تست.
 */
export function resetContainer(): void {
  container.clear();
  bootstrapped = false;
}
