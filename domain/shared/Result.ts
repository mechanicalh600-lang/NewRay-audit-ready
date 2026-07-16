/**
 * Result<T, E> — الگوی جایگزین throw برای خطاهای Domain
 *
 * چرا؟ چون throw کردن از داخل Aggregate، جریان کنترل را مخفی می‌کند
 * و خطاهای Domain را با خطاهای سیستم اشتباه می‌گیرد.
 *
 * Aggregate‌ها باید invariant‌ها را به‌صورت Result برگردانند، نه throw.
 * فقط خطاهای غیرمنتظره (bug) باید throw شوند.
 *
 * @example
 * const result = workOrder.complete(actorId);
 * if (result.isErr()) {
 *   toast.error(result.error.message);
 *   return;
 * }
 */

export type Ok<T> = { ok: true; value: T };
export type Err<E> = { ok: false; error: E };

export type Result<T, E = DomainError> = Ok<T> | Err<E>;

export const ok = <T>(value: T): Ok<T> => ({ ok: true, value });
export const err = <E = DomainError>(error: E): Err<E> => ({ ok: false, error });

// ===== Domain Error =====

export type DomainErrorKind =
  | 'INVARIANT_VIOLATION'
  | 'INVALID_TRANSITION'
  | 'NOT_FOUND'
  | 'PERMISSION_DENIED'
  | 'VALIDATION'
  | 'CONFLICT';

export interface DomainError {
  kind: DomainErrorKind;
  message: string;
  code?: string;
  details?: Record<string, unknown>;
}

export const domainError = (
  kind: DomainErrorKind,
  message: string,
  details?: Record<string, unknown>
): DomainError => ({ kind, message, details });

// Helpers رایج
export const invariantViolation = (message: string, details?: Record<string, unknown>): DomainError =>
  domainError('INVARIANT_VIOLATION', message, details);

export const invalidTransition = (from: string, to: string, details?: Record<string, unknown>): DomainError =>
  domainError('INVALID_TRANSITION', `انتقال وضعیت «${from}» به «${to}» مجاز نیست.`, { from, to, ...details });

export const notFound = (entity: string, id: string): DomainError =>
  domainError('NOT_FOUND', `${entity} با شناسه «${id}» یافت نشد.`, { entity, id });

export const permissionDenied = (action: string): DomainError =>
  domainError('PERMISSION_DENIED', `شما مجوز «${action}» را ندارید.`, { action });
