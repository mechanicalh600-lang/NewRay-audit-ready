/**
 * Event Bus — تکامل‌یافته از services/eventBus.ts
 *
 * این نسخه:
 * - DomainEvent نوع‌امن قبول می‌کند (نه string + any)
 * - Multi-backend پشتیبانی می‌کند (in-memory + persistent)
 * - به services/eventBus.ts موجود backward compatible است
 *
 * مسیر مهاجرت:
 *   services/eventBus.ts (فعلی) → lib/event-bus/EventBus.ts (این فایل)
 *   در RC4 هر دو وجود دارند؛ در RC5 قدیمی حذف می‌شود.
 */

import { DomainEvent } from '../../domain/shared';
import { EventBusBackend, InMemoryBackend, PersistentBackend, MultiBackend } from './EventBusBackend';

export class EventBus {
  private backend: EventBusBackend;
  private static instance: EventBus | null = null;

  constructor(backend?: EventBusBackend) {
    this.backend = backend || new InMemoryBackend();
  }

  /** انتشار یک DomainEvent */
  async publish(event: DomainEvent): Promise<void> {
    await this.backend.publish(event);
  }

  /** اشتراک در یک نوع event — بر اساس eventType */
  subscribe(eventType: string, handler: (event: DomainEvent) => void | Promise<void>): () => void {
    return this.backend.subscribe(eventType, handler);
  }

  /** تنظیم backend (برای تست یا پیکربندی production) */
  setBackend(backend: EventBusBackend): void {
    this.backend = backend;
  }

  /** Singleton — با backend پیش‌فرض */
  static getInstance(): EventBus {
    if (!EventBus.instance) {
      // در محیط browser، persistent + in-memory؛ در node فقط in-memory
      const backend = typeof window !== 'undefined'
        ? new MultiBackend([new InMemoryBackend(), new PersistentBackend()])
        : new InMemoryBackend();
      EventBus.instance = new EventBus(backend);
    }
    return EventBus.instance;
  }
}

export const eventBus = EventBus.getInstance();

export { InMemoryBackend, PersistentBackend, MultiBackend, PostgresListenNotifyBackend } from './EventBusBackend';
export type { EventBusBackend } from './EventBusBackend';
