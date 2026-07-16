/**
 * Event Bus Backends — تکامل از in-memory به persistent
 *
 * طبق توصیه CTO: in-memory برای V1 خوب است، اما اگر Notification Service
 * جدا شود، دیگر جواب نمی‌دهد. باید به PostgreSQL LISTEN/NOTIFY یا Queue برسد.
 *
 * این فایل سه backend ارائه می‌دهد:
 * 1. InMemoryBackend  — همان فعلی، برای تست/single-tab
 * 2. PersistentBackend — نوشتن در domain_events (append-only)
 * 3. PostgresListenNotifyBackend — interface آماده برای cross-process (RC5)
 *
 * معماری:
 *   Producer → EventBus.publish(domainEvent)
 *                   ↓
 *              [InMemory] + [Persistent]  (MultiBackend)
 *                   ↓                          ↓
 *              local handlers           domain_events table
 *                                            ↓
 *                                   poller/LISTEN → consumers
 */

import { DomainEvent } from '../../domain/shared';

// ===== Backend Interface =====

export interface EventBusBackend {
  publish(event: DomainEvent): Promise<void>;
  subscribe(eventType: string, handler: (event: DomainEvent) => void | Promise<void>): () => void;
}

// ===== In-Memory Backend =====

type Handler = (event: DomainEvent) => void | Promise<void>;

export class InMemoryBackend implements EventBusBackend {
  private handlers: Map<string, Set<Handler>> = new Map();
  private log: DomainEvent[] = [];
  private maxLog = 100;

  async publish(event: DomainEvent): Promise<void> {
    this.log.unshift(event);
    if (this.log.length > this.maxLog) this.log.pop();

    const handlers = this.handlers.get(event.eventType) || new Set();
    const allHandlers = [...handlers];
    // همچنین handler‌های wildcard
    const wildcardHandlers = this.handlers.get('*') || new Set();
    allHandlers.push(...wildcardHandlers);

    await Promise.all(
      allHandlers.map(async (h) => {
        try {
          await h(event);
        } catch (e) {
          console.warn(`[EventBus:InMemory] Handler error for "${event.eventType}":`, e);
        }
      })
    );
  }

  subscribe(eventType: string, handler: Handler): () => void {
    if (!this.handlers.has(eventType)) {
      this.handlers.set(eventType, new Set());
    }
    this.handlers.get(eventType)!.add(handler);
    return () => {
      this.handlers.get(eventType)?.delete(handler);
    };
  }

  getLog(): readonly DomainEvent[] {
    return this.log;
  }

  clear(): void {
    this.handlers.clear();
    this.log = [];
  }
}

// ===== Persistent Backend (writes to domain_events table) =====

export class PersistentBackend implements EventBusBackend {
  private inMemory = new InMemoryBackend();

  constructor(private apiEndpoint: string = '/api/domain-events') {}

  async publish(event: DomainEvent): Promise<void> {
    // ابتدا در handler‌های محلی پخش کن (برای response سریع)
    await this.inMemory.publish(event);

    // سپس در DB بنویس (برای persistence و cross-tab/process)
    if (typeof fetch === 'undefined') return;
    try {
      const port = (typeof window !== 'undefined' && (window as any).__API_PORT) || '3001';
      await fetch(`${this.apiEndpoint}?XTransformPort=${port}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(event),
        keepalive: true,
      });
    } catch (e) {
      // silent — اگر DB در دسترس نباشد، حداقل local handlers اجرا شدند
      console.warn('[EventBus:Persistent] Failed to persist event:', e);
    }
  }

  subscribe(eventType: string, handler: Handler): () => void {
    return this.inMemory.subscribe(eventType, handler);
  }
}

// ===== Postgres LISTEN/NOTIFY Backend (interface for RC5) =====
/**
 * این backend فقط interface است. پیاده‌سازی واقعی در backend service
 * با node-postgres یا bun:pg خواهد بود. در RC5 فعال می‌شود.
 *
 *   const backend = new PostgresListenNotifyBackend({ connectionString });
 *   await backend.connect();
 *   await backend.publish(event);  // SELECT pg_notify('domain_events', $1)
 *   backend.subscribe('work_order.created', handler);  // LISTEN domain_events
 */

export interface PostgresListenNotifyOptions {
  connectionString: string;
  channel?: string;
}

export class PostgresListenNotifyBackend implements EventBusBackend {
  private handlers: Map<string, Set<Handler>> = new Map();
  private connected = false;
  private options: PostgresListenNotifyOptions;

  constructor(options: PostgresListenNotifyOptions) {
    this.options = { channel: 'domain_events', ...options };
  }

  async connect(): Promise<void> {
    if (this.connected) return;
    // پیاده‌سازی واقعی در RC5:
    //   const client = new pg.Client(this.options.connectionString);
    //   await client.connect();
    //   await client.query(`LISTEN ${this.options.channel}`);
    //   client.on('notification', (msg) => {
    //     const event = JSON.parse(msg.payload);
    //     this.dispatch(event);
    //   });
    this.connected = true;
    console.log(`[EventBus:LISTEN/NOTIFY] Interface ready (channel: ${this.options.channel}). Actual connection in RC5.`);
  }

  async publish(event: DomainEvent): Promise<void> {
    if (!this.connected) {
      throw new Error('LISTEN/NOTIFY backend not connected. Call connect() first.');
    }
    // پیاده‌سازی واقعی:
    //   await client.query(`NOTIFY ${this.options.channel}, $1`, [JSON.stringify(event)]);
    // فعلاً فقط dispatch محلی
    await this.dispatch(event);
  }

  subscribe(eventType: string, handler: Handler): () => void {
    if (!this.handlers.has(eventType)) {
      this.handlers.set(eventType, new Set());
    }
    this.handlers.get(eventType)!.add(handler);
    return () => {
      this.handlers.get(eventType)?.delete(handler);
    };
  }

  private async dispatch(event: DomainEvent): Promise<void> {
    const handlers = this.handlers.get(event.eventType) || new Set();
    await Promise.all(
      [...handlers].map(async (h) => {
        try { await h(event); } catch (e) { console.warn('[EventBus:LISTEN/NOTIFY] handler error:', e); }
      })
    );
  }
}

// ===== Multi-Backend (نوشتن به چند backend همزمان) =====

export class MultiBackend implements EventBusBackend {
  private backends: EventBusBackend[];

  constructor(backends: EventBusBackend[]) {
    this.backends = backends;
  }

  async publish(event: DomainEvent): Promise<void> {
    await Promise.all(this.backends.map((b) => b.publish(event).catch(() => {})));
  }

  subscribe(eventType: string, handler: Handler): () => void {
    const unsubscribers = this.backends.map((b) => b.subscribe(eventType, handler));
    return () => unsubscribers.forEach((u) => u());
  }
}
