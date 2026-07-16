/**
 * Event Bus Listeners — اتصال event‌ها به موتورها
 *
 * این فایل listener‌های Event Bus را ثبت می‌کند.
 * هر listener یک موتور را به event‌های مربوط متصل می‌کند.
 *
 * نحوه استفاده:
 *   import { initializeEventListeners } from './services/eventListeners';
 *   initializeEventListeners(); // در App.tsx یک‌بار صدا زده شود
 */
import { eventBus, EVENTS } from './eventBus';
import { createNotification } from './notifications';

let initialized = false;

export function initializeEventListeners() {
  if (initialized) return;
  initialized = true;

  // ===== Notification Listener =====
  // وقتی یک آیتم کارتابل به کاربر اختصاص می‌یابد، notification بساز
  eventBus.subscribe(EVENTS.CARTABLE_ASSIGNED, async (payload: {
    userId: string;
    title: string;
    message: string;
    link?: string;
  }) => {
    try {
      await createNotification({
        userId: payload.userId,
        type: 'cartable_assigned',
        title: payload.title,
        message: payload.message,
        link: payload.link || '/inbox',
      });
    } catch (e) {
      console.warn('[EventBus:Notification] Failed to create notification:', e);
    }
  });

  // وقتی دستور کار جدید ساخته می‌شود، به درخواست‌کننده notification بده
  eventBus.subscribe(EVENTS.WORK_ORDER_CREATED, async (payload: {
    userId?: string;
    trackingCode: string;
    title: string;
  }) => {
    if (!payload.userId) return;
    try {
      await createNotification({
        userId: payload.userId,
        type: 'work_order_status_change',
        title: `دستور کار جدید: ${payload.trackingCode}`,
        message: payload.title,
        link: '/work-orders',
      });
    } catch (e) {
      console.warn('[EventBus:Notification] WO created notification failed:', e);
    }
  });

  // وقتی PM خودکار دستور کار می‌سازد
  eventBus.subscribe(EVENTS.PM_WORK_ORDER_GENERATED, async (payload: {
    count: number;
  }) => {
    console.log(`[EventBus:PM] Generated ${payload.count} PM work orders`);
  });

  // وقتی کاربر قفل می‌شود
  eventBus.subscribe(EVENTS.USER_LOCKED, async (payload: {
    username: string;
    ip: string;
  }) => {
    console.warn(`[EventBus:Security] User locked: ${payload.username} from ${payload.ip}`);
    // در آینده: ارسال ایمیل به مدیر
  });

  // ===== Audit Listener (آینده) =====
  // eventBus.subscribe(EVENTS.CARTABLE_ASSIGNED, async (payload) => {
  //   await auditLog('cartable_assigned', payload);
  // });

  // ===== Dashboard Cache Listener (آینده) =====
  // eventBus.subscribe(EVENTS.WORK_ORDER_CREATED, async () => {
  //   invalidateDashboardCache();
  // });
}
