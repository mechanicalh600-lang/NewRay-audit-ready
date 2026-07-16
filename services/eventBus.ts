/**
 * Event Bus MVP — ارتباط decoupled بین موتورها
 *
 * بر اساس مانیفست معماری V2: موتورها مستقیماً همدیگر را صدا نزنند.
 * به‌جای آن، event منتشر کنند و listener‌ها واکنش نشان دهند.
 *
 * نمونه:
 *   Workflow → publish('cartable.assigned', { itemId, userId })
 *                  ↓
 *   Notification Listener → createNotification()
 *   Audit Listener → audit_log
 *   Dashboard Listener → invalidate cache
 *
 * این نسخه MVP است (in-memory، single-tab).
 * در آینده: persistent event_log + cross-tab + server-side.
 */

type EventHandler = (payload: any) => void | Promise<void>;

interface EventSubscription {
  id: string;
  eventName: string;
  handler: EventHandler;
}

class EventBus {
  private subscriptions: Map<string, EventSubscription[]> = new Map();
  private log: { event: string; timestamp: string; payloadHash: string }[] = [];
  private maxLogSize = 100;

  /**
   * اشتراک در یک event
   * @returns تابع لغو اشتراک
   */
  subscribe(eventName: string, handler: EventHandler): () => void {
    const id = `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const sub: EventSubscription = { id, eventName, handler };

    if (!this.subscriptions.has(eventName)) {
      this.subscriptions.set(eventName, []);
    }
    this.subscriptions.get(eventName)!.push(sub);

    // برگرداندن unsubscriber
    return () => {
      const subs = this.subscriptions.get(eventName);
      if (subs) {
        this.subscriptions.set(eventName, subs.filter(s => s.id !== id));
      }
    };
  }

  /**
   * انتشار یک event
   */
  async publish(eventName: string, payload?: any): Promise<void> {
    // لاگ event
    const payloadHash = JSON.stringify(payload).slice(0, 100);
    this.log.unshift({ event: eventName, timestamp: new Date().toISOString(), payloadHash });
    if (this.log.length > this.maxLogSize) this.log.pop();

    // فراخوانی همه handler‌ها
    const subs = this.subscriptions.get(eventName) || [];
    const promises = subs.map(async (sub) => {
      try {
        await sub.handler(payload);
      } catch (e) {
        console.warn(`[EventBus] Handler error for "${eventName}":`, e);
      }
    });

    await Promise.all(promises);
  }

  /**
   * دریافت لاگ event‌ها (برای debug)
   */
  getLog() {
    return this.log;
  }

  /**
   * پاک کردن همه اشتراک‌ها
   */
  clear() {
    this.subscriptions.clear();
    this.log = [];
  }
}

// ===== Singleton =====
export const eventBus = new EventBus();

// ===== Event Names (تایپ‌امن) =====
export const EVENTS = {
  // Workflow
  CARTABLE_ASSIGNED: 'cartable.assigned',
  CARTABLE_CREATED: 'cartable.created',
  CARTABLE_STEP_CHANGED: 'cartable.step_changed',
  CARTABLE_FINISHED: 'cartable.finished',

  // Work Orders
  WORK_ORDER_CREATED: 'work_order.created',
  WORK_ORDER_STATUS_CHANGED: 'work_order.status_changed',

  // PM
  PM_WORK_ORDER_GENERATED: 'pm.work_order_generated',
  PM_OVERDUE: 'pm.overdue',

  // Forms
  FORM_SAVED: 'form.saved',
  FORM_VALIDATION_FAILED: 'form.validation_failed',

  // Notifications
  NOTIFICATION_CREATED: 'notification.created',
  NOTIFICATION_READ: 'notification.read',

  // Auth
  USER_LOGIN: 'user.login',
  USER_LOGOUT: 'user.logout',
  USER_LOCKED: 'user.locked',

  // System
  APP_SETTINGS_CHANGED: 'app.settings_changed',
} as const;

export default eventBus;
