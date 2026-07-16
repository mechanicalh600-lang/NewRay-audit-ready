/**
 * کلاینت API رای‌نو — PostgreSQL + local-api-server (بدون Supabase Cloud)
 */
import { RayApiClient } from './lib/rayApi';
import { getSessionToken } from './utils/sessionToken';

function readEnv(key: string, legacy?: string): string {
  const v = (import.meta.env[key as keyof ImportMetaEnv] as string | undefined)?.trim();
  if (v) return v;
  if (legacy) {
    const old = (import.meta.env[legacy as keyof ImportMetaEnv] as string | undefined)?.trim();
    if (old) return old;
  }
  if (typeof window !== 'undefined') return window.location.origin;
  return '';
}

export const apiUrl = readEnv('VITE_API_URL', 'VITE_SUPABASE_URL');
export const apiKey = readEnv('VITE_API_KEY', 'VITE_SUPABASE_ANON_KEY');

export const apiConfigured = Boolean(apiUrl && apiKey);

export const apiRestBaseUrl = apiUrl ? `${apiUrl.replace(/\/$/, '')}/rest/v1` : '';
/** @deprecated */
export const supabaseRestBaseUrl = apiRestBaseUrl;

if (!apiConfigured && import.meta.env.MODE === 'development') {
  console.warn(
    'VITE_API_URL و VITE_API_KEY را در .env.local تنظیم کنید. dev: npm run dev:stack'
  );
}

/** fetch باید bound باشد — وگرنه Illegal invocation در مرورگر */
const httpFetch: typeof fetch = (input, init) => fetch(input, init);

export const api = new RayApiClient(apiUrl, apiKey, httpFetch, getSessionToken);

/** @deprecated — از `api` استفاده کنید */
export const supabase = api;
export const supabaseConfigured = apiConfigured;

export default api;
