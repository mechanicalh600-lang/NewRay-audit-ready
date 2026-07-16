import { api } from '../apiClient';
import { resolveTrackingPrefix } from './trackingPrefixes';
import {
  formatReportTrackingCode,
  nextReportTrackingSequence,
  parseShamsiYearMonth,
  reportTrackingPeriodSuffix,
  shamsiYearPart3,
} from '../utils/reportTrackingCode';

const REPORT_TRACKING_CODE_TABLES = [
  'report_records',
  'control_room_reports',
  'shift_reports',
  'lab_reports',
  'scale_reports',
  'warehouse_reports',
  'hse_reports',
  'production_reports',
  'cartable_items',
] as const;

async function fetchNextReportTrackingCodeSequential(
  prefix: string,
  yearPart: number,
  month: number
): Promise<string> {
  const period = reportTrackingPeriodSuffix(yearPart, month);
  const pattern = prefix + period;
  const found = await Promise.all(
    REPORT_TRACKING_CODE_TABLES.map(async (table) => {
      try {
        const { data, error } = await api
          .from(table)
          .select('tracking_code')
          .ilike('tracking_code', `${pattern}%`)
          .order('tracking_code', { ascending: false })
          .limit(1);
        if (error || !data?.length) return null;
        return String(data[0].tracking_code || '') || null;
      } catch {
        return null;
      }
    })
  );
  const maxCode = found.filter((c): c is string => !!c).sort().pop() ?? null;
  const nextSeq = nextReportTrackingSequence(maxCode);
  if (nextSeq > 99999) throw new Error('شمارنده کد گزارش از حد مجاز گذشت');
  return formatReportTrackingCode(prefix, yearPart, month, nextSeq);
}

/** کد پیگیری موجود در ویرایش، یا کد جدید در ثبت */
export async function resolveReportTrackingCode(
  editingId: string | null | undefined,
  existingRecords: Array<{ id: string; tracking_code?: string | null; code?: string | null }>,
  modulePath: string,
  reportDate?: string | null
): Promise<string> {
  if (editingId) {
    const row = existingRecords.find((r) => r.id === editingId);
    const existing = row?.tracking_code || row?.code;
    if (existing) return existing;
  }
  return fetchNextReportTrackingCode(modulePath, reportDate);
}

export async function fetchNextReportTrackingCode(
  prefixOrPath: string,
  reportDate?: string | null
): Promise<string> {
  const prefix = await resolveTrackingPrefix(prefixOrPath);
  const { year, month } = parseShamsiYearMonth(reportDate);
  const yearPart = shamsiYearPart3(year);
  try {
    const { data, error } = await api.rpc('get_next_report_tracking_code', {
      prefix_input: prefix,
      year_part: yearPart,
      month_part: month,
    });
    if (error) throw error;
    if (typeof data === 'string' && data.trim()) return data;
    throw new Error('empty rpc result');
  } catch (e) {
    console.warn('get_next_report_tracking_code fallback:', e);
    return fetchNextReportTrackingCodeSequential(prefix, yearPart, month);
  }
}

export async function fetchNextTrackingCode(prefixOrPath: string): Promise<string> {
  const prefix = await resolveTrackingPrefix(prefixOrPath);
  // اولویت ۱: تابع thread-safe (race condition ندارد)
  try {
    const { data, error } = await api.rpc('get_next_tracking_code_safe', { prefix_input: prefix });
    if (!error && typeof data === 'string' && data.trim()) return data;
  } catch {
    // ادامه به fallback
  }
  // اولویت ۲: تابع قدیمی (ممکن است race condition داشته باشد)
  try {
    const { data, error } = await api.rpc('get_next_tracking_code', { prefix_input: prefix });
    if (!error && typeof data === 'string' && data.trim()) return data;
  } catch {
    // ادامه به fallback
  }
  // fallback نهایی: عدد تصادفی (فقط در صورت شکست کامل سرور)
  return prefix + Math.floor(Math.random() * 9000 + 1000);
}

export async function fetchNextWorkOrderCode(prefixOrPath: string): Promise<string> {
  const prefix = await resolveTrackingPrefix(prefixOrPath);
  try {
    const { data, error } = await api
      .from('work_orders')
      .select('tracking_code')
      .ilike('tracking_code', `${prefix}%`)
      .order('created_at', { ascending: false })
      .limit(1);

    if (error) throw error;

    if (data && data.length > 0) {
      const lastCode = data[0].tracking_code;
      const numPart = lastCode.replace(prefix, '');
      const nextNum = parseInt(numPart, 10) + 1;
      if (!isNaN(nextNum)) return prefix + String(nextNum).padStart(4, '0');
    }
    return prefix + '0001';
  } catch {
    return fetchNextTrackingCode(prefixOrPath);
  }
}

export async function fetchNextShiftCode(prefixOrPath: string): Promise<string> {
  const prefix = await resolveTrackingPrefix(prefixOrPath);
  try {
    const { data, error } = await api.rpc('get_next_shift_code_from_prefix', { prefix_input: prefix });
    if (error) return prefix + Math.floor(Math.random() * 9000 + 1000);
    return data as string;
  } catch {
    return prefix + Math.floor(Math.random() * 9000 + 1000);
  }
}
