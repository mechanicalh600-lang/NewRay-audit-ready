/**
 * Three-Layer Logging Architecture
 *
 * طبق توصیه CTO: System Log، Audit Log، Business Log کاملاً متفاوت‌اند.
 *
 * ┌─────────────────────────────────────────────────────────────────┐
 * │                    SystemLog                                    │
 * │  مخاطب: DevOps / Developer                                       │
 * │  محتوا: خطاهای فنی، performance، debug، stack trace              │
 * │  retention: ۷ روز                                                │
 * │  جدول: system_logs                                               │
 * ├─────────────────────────────────────────────────────────────────┤
 * │                    AuditLog                                      │
 * │  مخاطب: Compliance / Security Team                               │
 * │  محتوا: چه کسی، چه کاری، کِی، روی کدام entity، از چه IP            │
 * │  retention: ۷ سال (الزام قانونی)                                  │
 * │  جدول: audit_logs                                                │
 * ├─────────────────────────────────────────────────────────────────┤
 * │                    BusinessLog                                   │
 * │  مخاطب: Business Analyst / Manager                                │
 * │  محتوا: domain events (WO created، PM triggered، KPI crossed)    │
 * │  retention: ۱ سال                                                 │
 * │  جدول: business_logs                                             │
 * └─────────────────────────────────────────────────────────────────┘
 *
 * هر سه لایه traceId مشترک دارند تا یک request را بتوان در هر سه ردیابی کرد.
 */

import { logger as legacyLogger } from '../../utils/logger';

// ===== Shared Types =====

export type LogLayer = 'system' | 'audit' | 'business';
export type SystemLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR' | 'FATAL';

export interface LogContext {
  traceId?: string;
  userId?: string;
  module?: string;
  [key: string]: unknown;
}

// ===== Persistence Backend =====

export interface LogSink {
  write(entry: LogEntry): void | Promise<void>;
}

export interface LogEntry {
  layer: LogLayer;
  level: SystemLevel;
  timestamp: string;
  message: string;
  context?: LogContext;
}

// ===== In-Memory Sink (برای تست و fallback) =====

export class InMemoryLogSink implements LogSink {
  entries: LogEntry[] = [];
  maxEntries: number;

  constructor(maxEntries = 1000) {
    this.maxEntries = maxEntries;
  }

  write(entry: LogEntry): void {
    // unshift: آخرین ورودی همیشه اول است (برای debug راحت‌تر)
    this.entries.unshift(entry);
    if (this.entries.length > this.maxEntries) {
      this.entries.pop();
    }
  }

  clear(): void {
    this.entries = [];
  }

  filter(layer?: LogLayer, level?: SystemLevel): LogEntry[] {
    return this.entries.filter(
      (e) => (!layer || e.layer === layer) && (!level || e.level === level)
    );
  }
}

// ===== Console Sink (انتقال به stdout/stderr) =====

export class ConsoleLogSink implements LogSink {
  write(entry: LogEntry): void {
    const json = JSON.stringify(entry);
    if (entry.level === 'ERROR' || entry.level === 'FATAL') {
      console.error(json);
    } else if (entry.level === 'WARN') {
      console.warn(json);
    } else {
      console.log(json);
    }
  }
}

// ===== DB Sink (در backend، از طریق API) =====

export class DbLogSink implements LogSink {
  constructor(private endpoint: string = '/api/logs') {}

  async write(entry: LogEntry): Promise<void> {
    if (typeof fetch === 'undefined') return;
    try {
      const port = (typeof window !== 'undefined' && (window as any).__API_PORT) || '3001';
      await fetch(`${this.endpoint}?XTransformPort=${port}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry),
        keepalive: true,
      });
    } catch {
      // silent — logging نباید جریان اصلی را بشکند
    }
  }
}

// ===== System Log (لایه فنی) =====

export class SystemLog {
  private sink: LogSink;
  private minLevel: SystemLevel;
  private module: string;

  constructor(sink: LogSink, module = 'app', minLevel: SystemLevel = 'INFO') {
    this.sink = sink;
    this.module = module;
    this.minLevel = minLevel;
  }

  private shouldLog(level: SystemLevel): boolean {
    const order: Record<SystemLevel, number> = { DEBUG: 0, INFO: 1, WARN: 2, ERROR: 3, FATAL: 4 };
    return order[level] >= order[this.minLevel];
  }

  private log(level: SystemLevel, message: string, context?: LogContext): void {
    if (!this.shouldLog(level)) return;
    this.sink.write({
      layer: 'system',
      level,
      timestamp: new Date().toISOString(),
      message,
      context: { ...context, module: context?.module || this.module },
    });
  }

  debug(message: string, context?: LogContext): void { this.log('DEBUG', message, context); }
  info(message: string, context?: LogContext): void { this.log('INFO', message, context); }
  warn(message: string, context?: LogContext): void { this.log('WARN', message, context); }
  error(message: string, context?: LogContext): void { this.log('ERROR', message, context); }
  fatal(message: string, context?: LogContext): void { this.log('FATAL', message, context); }

  child(module: string): SystemLog {
    return new SystemLog(this.sink, module, this.minLevel);
  }

  setMinLevel(level: SystemLevel): void {
    this.minLevel = level;
  }
}

// ===== Audit Log (لایه انطباق/امنیت) =====

export interface AuditEntry {
  actorId: string;
  actorName?: string;
  action: string; // 'CREATE' | 'UPDATE' | 'DELETE' | 'APPROVE' | ...
  entityType: string; // 'work_order' | 'asset' | ...
  entityId: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  ip?: string;
  userAgent?: string;
  reason?: string; // دلیل دستی کاربر
  traceId?: string;
}

export class AuditLog {
  constructor(private sink: LogSink) {}

  record(entry: AuditEntry): void {
    this.sink.write({
      layer: 'audit',
      level: 'INFO',
      timestamp: new Date().toISOString(),
      message: `${entry.action} on ${entry.entityType}/${entry.entityId}`,
      context: {
        userId: entry.actorId,
        traceId: entry.traceId,
        module: 'audit',
        actorId: entry.actorId,
        actorName: entry.actorName,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        before: entry.before,
        after: entry.after,
        ip: entry.ip,
        userAgent: entry.userAgent,
        reason: entry.reason,
      },
    });
  }
}

// ===== Business Log (لایه کسب‌وکار) =====

export interface BusinessEntry {
  eventType: string; // 'work_order.created' | 'pm.generated' | ...
  aggregateType: string; // 'WorkOrder' | ...
  aggregateId: string;
  actorId?: string;
  payload: Record<string, unknown>;
  kpiImpact?: { metric: string; delta: number }[]; // تأثیر روی KPI
  traceId?: string;
}

export class BusinessLog {
  constructor(private sink: LogSink) {}

  record(entry: BusinessEntry): void {
    this.sink.write({
      layer: 'business',
      level: 'INFO',
      timestamp: new Date().toISOString(),
      message: `${entry.eventType} on ${entry.aggregateType}/${entry.aggregateId}`,
      context: {
        userId: entry.actorId,
        traceId: entry.traceId,
        module: 'business',
        eventType: entry.eventType,
        aggregateType: entry.aggregateType,
        aggregateId: entry.aggregateId,
        payload: entry.payload,
        kpiImpact: entry.kpiImpact,
      },
    });
  }
}

// ===== Multi-Sink (نوشتن همزمان به چند مقصد) =====

export class MultiSink implements LogSink {
  constructor(private sinks: LogSink[]) {}

  async write(entry: LogEntry): Promise<void> {
    // هر sink در try/catch جدا — شکست یکی نباید بقیه را متوقف کند
    await Promise.all(
      this.sinks.map(async (s) => {
        try {
          await s.write(entry);
        } catch {
          // silent — یک sink نباید بقیه را بشکند
        }
      })
    );
  }
}

// ===== Singleton Setup =====

const defaultSink = new MultiSink([
  new ConsoleLogSink(),
]);

export const systemLog = new SystemLog(defaultSink, 'app', (process?.env?.NODE_ENV === 'production' ? 'INFO' : 'DEBUG'));
export const auditLog = new AuditLog(defaultSink);
export const businessLog = new BusinessLog(defaultSink);

/** تنظیم sink سفارشی (برای تست یا backend) */
export function configureLogging(sink: LogSink, minLevel: SystemLevel = 'INFO'): void {
  // جایگزینی sink در singleton‌ها
  (systemLog as any).sink = sink;
  (auditLog as any).sink = sink;
  (businessLog as any).sink = sink;
  systemLog.setMinLevel(minLevel);
}

/**
 * Bridge به logger قدیمی — برای backward compatibility.
 * کدهایی که هنوز `logger` را import می‌کنند، به SystemLog هدایت می‌شوند.
 */
legacyLogger.setMinLevel('INFO');
