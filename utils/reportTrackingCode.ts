import { getShamsiDate } from './index';

/** سال/ماه شمسی از رشته yyyy/mm/dd یا yyyy-mm-dd */
export function parseShamsiYearMonth(dateStr?: string | null): { year: number; month: number } {
  const raw = String(dateStr || getShamsiDate()).trim().replace(/-/g, '/');
  const parts = raw.split('/');
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  return {
    year: Number.isFinite(year) && year > 0 ? year : 1400,
    month: Number.isFinite(month) && month >= 1 && month <= 12 ? month : 1,
  };
}

/** سه رقم آخر سال شمسی (مثلاً 1405 → 405) */
export function shamsiYearPart3(year: number): number {
  return Math.abs(Math.trunc(year)) % 1000;
}

/** بخش سال+ماه در کد رهگیری (مثلاً 40504) */
export function reportTrackingPeriodSuffix(yearPart: number, month: number): string {
  const y = String(Math.abs(Math.trunc(yearPart)) % 1000).padStart(3, '0');
  const m = String(Math.max(1, Math.min(Math.abs(Math.trunc(month)), 12))).padStart(2, '0');
  return y + m;
}

/** شمارنده بعدی از آخرین کد (۵ رقم، از 00001) */
export function nextReportTrackingSequence(lastCode: string | null | undefined): number {
  if (!lastCode) return 1;
  const tail = String(lastCode).slice(-5);
  const parsed = parseInt(tail, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return 1;
  return parsed + 1;
}

/** ساخت کد کامل: PREFIX + سال۳ + ماه۲ + شمارنده۵ */
export function formatReportTrackingCode(
  prefix: string,
  yearPart: number,
  month: number,
  sequence: number
): string {
  const seq = Math.max(1, Math.min(Math.trunc(sequence), 99999));
  return prefix + reportTrackingPeriodSuffix(yearPart, month) + String(seq).padStart(5, '0');
}
