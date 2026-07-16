import { api } from '../apiClient';

/** مسیر منو → ستون app_settings */
export const LINKED_PATH_TO_SETTINGS_KEY: Record<string, string> = {
  '/work-orders': 'work_order_prefix',
  '/pm-scheduler': 'pm_plan_prefix',
  '/part-requests': 'request_part_prefix',
  '/purchases': 'purchase_request_prefix',
  '/meetings': 'meeting_prefix',
  '/suggestions': 'suggestion_prefix',
  '/hse-report': 'incident_prefix',
  '/lab-report': 'lab_report_prefix_col',
  '/scale-report': 'scale_report_prefix_col',
  '/warehouse-report': 'warehouse_report_prefix_col',
  '/documents': 'document_prefix',
  '/projects': 'project_prefix',
  '/training-courses': 'training_course_prefix',
  '/permits': 'ptw_prefix',
  '/control-room': 'control_room_prefix',
  '/production-report': 'production_report_prefix',
  '/missions': 'mission_prefix',
  '/factory-exit': 'factory_exit_prefix',
  '/service-repair': 'service_repair_prefix',
};

/** پیشوند ثابت (بدون مسیر) → ستون app_settings */
export const PREFIX_VALUE_TO_SETTINGS_KEY: Record<string, string> = {
  'W-IN': 'warehouse_entry_prefix',
  'W-OUT': 'warehouse_exit_prefix',
};

/** پیشوند پیش‌فرض وقتی DB در دسترس نیست */
export const DEFAULT_PREFIX_BY_PATH: Record<string, string> = {
  '/work-orders': 'WO',
  '/pm-scheduler': 'PM',
  '/part-requests': 'PR',
  '/purchases': 'PUR',
  '/meetings': 'MT',
  '/suggestions': 'SUG',
  '/hse-report': 'HSE',
  '/lab-report': 'LAB',
  '/scale-report': 'SC-',
  '/warehouse-report': 'WH-',
  '/documents': 'DOC',
  '/projects': 'PROJ',
  '/training-courses': 'TRN',
  '/permits': 'PTW',
  '/control-room': 'CR-',
  '/production-report': 'PR-',
  '/missions': 'MIS',
  '/factory-exit': 'FEX',
  '/service-repair': 'SRV',
  '/shift-report': 'T',
  '/shift-handover': 'T',
};

type PrefixCache = {
  loadedAt: number;
  byPath: Map<string, string>;
  byLiteral: Map<string, string>;
};

let cache: PrefixCache | null = null;
const TTL_MS = 60_000;

async function loadCache(): Promise<PrefixCache> {
  const now = Date.now();
  if (cache && now - cache.loadedAt < TTL_MS) return cache;

  const byPath = new Map<string, string>(Object.entries(DEFAULT_PREFIX_BY_PATH));
  const byLiteral = new Map<string, string>();

  try {
    const [{ data: settingsRows }, { data: formats }] = await Promise.all([
      api.from('app_settings').select('*').order('created_at', { ascending: true }).limit(1),
      api.from('coding_formats').select('prefix_value, linked_to'),
    ]);

    const settings = Array.isArray(settingsRows) ? settingsRows[0] : settingsRows;

    for (const [path, key] of Object.entries(LINKED_PATH_TO_SETTINGS_KEY)) {
      const v = settings?.[key];
      if (typeof v === 'string' && v.trim()) byPath.set(path, v.trim());
    }
    for (const [prefix, key] of Object.entries(PREFIX_VALUE_TO_SETTINGS_KEY)) {
      const v = settings?.[key];
      if (typeof v === 'string' && v.trim()) byLiteral.set(prefix, v.trim());
    }

    for (const cf of formats || []) {
      const prefix = String(cf.prefix_value || '').trim();
      const path = cf.linked_to ? String(cf.linked_to).trim() : '';
      if (prefix && path) byPath.set(path, prefix);
      if (prefix) byLiteral.set(prefix, prefix);
    }

    if (settings) {
      for (const key of Object.values(LINKED_PATH_TO_SETTINGS_KEY)) {
        const v = settings[key];
        if (typeof v === 'string' && v.trim()) byLiteral.set(v.trim(), v.trim());
      }
      for (const key of Object.values(PREFIX_VALUE_TO_SETTINGS_KEY)) {
        const v = settings[key];
        if (typeof v === 'string' && v.trim()) byLiteral.set(v.trim(), v.trim());
      }
    }
  } catch {
    /* fallback defaults */
  }

  cache = { loadedAt: now, byPath, byLiteral };
  return cache;
}

/** پیشوند قدیمی در کد → مسیر منو */
const LEGACY_PREFIX_TO_PATH: Record<string, string> = {
  WO: '/work-orders',
  PM: '/pm-scheduler',
  PR: '/part-requests',
  PUR: '/purchases',
  MT: '/meetings',
  SUG: '/suggestions',
  HSE: '/hse-report',
  'HSE-': '/hse-report',
  LAB: '/lab-report',
  'LAB-': '/lab-report',
  'SC-': '/scale-report',
  SCL: '/scale-report',
  'WH-': '/warehouse-report',
  DOC: '/documents',
  PROJ: '/projects',
  TRN: '/training-courses',
  PTW: '/permits',
  'CR-': '/control-room',
  'PR-': '/production-report',
  MIS: '/missions',
  FEX: '/factory-exit',
  SRV: '/service-repair',
  T: '/shift-report',
  PERF: '/performance',
};

/** مسیر منو یا پیشوند — پیشوند نهایی برای get_next_tracking_code */
export async function resolveTrackingPrefix(pathOrPrefix: string): Promise<string> {
  const input = String(pathOrPrefix || '').trim();
  if (!input) return '';
  const lookup = input.startsWith('/') ? input : (LEGACY_PREFIX_TO_PATH[input] || input);
  const c = await loadCache();
  if (lookup.startsWith('/')) {
    return c.byPath.get(lookup) || DEFAULT_PREFIX_BY_PATH[lookup] || input;
  }
  return c.byLiteral.get(input) || input;
}

export function invalidateTrackingPrefixCache(): void {
  cache = null;
}

/** همگام‌سازی coding_formats → app_settings (برای ذخیره تنظیمات) */
export function syncCodingFormatsToSettingsPayload(
  settings: Record<string, unknown>,
  codingFormats: { prefix_value: string; linked_to: string | null }[],
): Record<string, unknown> {
  const payload = { ...settings };
  for (const cf of codingFormats) {
    const prefix = String(cf.prefix_value || '').trim();
    if (!prefix) continue;
    const key =
      PREFIX_VALUE_TO_SETTINGS_KEY[prefix] ||
      (cf.linked_to ? LINKED_PATH_TO_SETTINGS_KEY[cf.linked_to] : null);
    if (key) payload[key] = prefix;
  }
  return payload;
}

/** فیلدهای مجاز app_settings برای PATCH */
export function buildAppSettingsUpdatePayload(settings: Record<string, unknown>): Record<string, unknown> {
  const allowed = new Set([
    'org_name', 'org_logo', 'login_background',
    'session_timeout_minutes', 'maintenance_mode',
    'announcement_message', 'announcement_active',
    'max_upload_size_mb',
    'shift_a_start', 'shift_b_start', 'shift_c_start',
    'work_order_prefix', 'pm_plan_prefix', 'request_part_prefix',
    'purchase_request_prefix', 'meeting_prefix', 'suggestion_prefix',
    'incident_prefix', 'lab_report_prefix',
    'warehouse_entry_prefix', 'warehouse_exit_prefix',
    'scale_report_prefix', 'document_prefix', 'project_prefix',
    'training_course_prefix', 'ptw_prefix',
    'mission_prefix', 'factory_exit_prefix', 'service_repair_prefix',
    'control_room_prefix', 'production_report_prefix',
    'lab_report_prefix_col', 'scale_report_prefix_col', 'warehouse_report_prefix_col',
  ]);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(settings)) {
    if (allowed.has(k)) out[k] = v;
  }
  return out;
}
