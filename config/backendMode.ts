/**
 * بک‌اند رای‌نو — فقط PostgreSQL + local-api-server (بدون Supabase Cloud)
 */
export type BackendMode = 'local-api';

export function getBackendMode(): BackendMode {
  return 'local-api';
}

export function isLocalApiBackend(): boolean {
  return true;
}

/** @deprecated Supabase Cloud حذف شده */
export function isSupabaseCloudBackend(): boolean {
  return false;
}

export function apiBaseUrl(): string {
  return (
    (import.meta.env.VITE_API_URL || import.meta.env.VITE_SUPABASE_URL || '').trim()
    || (typeof window !== 'undefined' ? window.location.origin : '')
  ).replace(/\/$/, '');
}
