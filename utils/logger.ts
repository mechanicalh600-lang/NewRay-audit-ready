/**
 * Structured Logger — JSON logging برای Enterprise
 *
 * سطوح: DEBUG, INFO, WARN, ERROR, FATAL
 * فرمت: JSON با timestamp، level، message، context
 *
 * استفاده:
 *   import { logger } from '../utils/logger';
 *   logger.info('Work order created', { trackingCode: 'WO-0001' });
 *   logger.error('Database error', { error: e.message, table: 'work_orders' });
 */

type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR' | 'FATAL';

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  context?: Record<string, unknown>;
  module?: string;
  traceId?: string;
}

class Logger {
  private minLevel: LogLevel;
  private module: string;
  private traceId: string | null = null;

  constructor(module: string = 'app', minLevel: LogLevel = 'INFO') {
    this.module = module;
    this.minLevel = minLevel;
  }

  setTraceId(id: string | null) {
    this.traceId = id;
  }

  setMinLevel(level: LogLevel) {
    this.minLevel = level;
  }

  private shouldLog(level: LogLevel): boolean {
    const order: Record<LogLevel, number> = {
      DEBUG: 0, INFO: 1, WARN: 2, ERROR: 3, FATAL: 4,
    };
    return order[level] >= order[this.minLevel];
  }

  private log(level: LogLevel, message: string, context?: Record<string, unknown>) {
    if (!this.shouldLog(level)) return;

    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      message,
      module: this.module,
      ...(this.traceId && { traceId: this.traceId }),
      ...(context && Object.keys(context).length > 0 && { context }),
    };

    // خروجی به console (در آینده: فایل، external service)
    if (level === 'ERROR' || level === 'FATAL') {
      console.error(JSON.stringify(entry));
    } else if (level === 'WARN') {
      console.warn(JSON.stringify(entry));
    } else {
      console.log(JSON.stringify(entry));
    }
  }

  debug(message: string, context?: Record<string, unknown>) {
    this.log('DEBUG', message, context);
  }

  info(message: string, context?: Record<string, unknown>) {
    this.log('INFO', message, context);
  }

  warn(message: string, context?: Record<string, unknown>) {
    this.log('WARN', message, context);
  }

  error(message: string, context?: Record<string, unknown>) {
    this.log('ERROR', message, context);
  }

  fatal(message: string, context?: Record<string, unknown>) {
    this.log('FATAL', message, context);
  }

  /** ساخت logger با module متفاوت */
  child(module: string): Logger {
    const child = new Logger(module, this.minLevel);
    child.traceId = this.traceId;
    return child;
  }
}

// ===== Singleton =====
export const logger = new Logger();

export default logger;
