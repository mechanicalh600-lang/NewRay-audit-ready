import { UserRole } from '../types';
import { api, apiKey, apiConfigured } from '../apiClient';
import { sessionAuthHeaders, setSessionToken, clearSessionToken } from '../utils/sessionToken';

export interface AuthLoginResponse {
  id: string;
  username: string;
  role: UserRole;
  isDefaultPassword: boolean;
  fullName: string;
  personnelCode?: string;
  avatar?: string;
  colorTheme?: string;
  snowMode?: boolean;
  darkMode?: boolean;
  access_token?: string;
  expires_at?: number;
}

function authBaseUrl(): string {
  if (typeof window !== 'undefined') {
    return `${window.location.origin.replace(/\/$/, '')}/auth/v1`;
  }
  const url = (import.meta.env.VITE_API_URL || import.meta.env.VITE_SUPABASE_URL || '').trim();
  return `${url.replace(/\/$/, '')}/auth/v1`;
}

function authRequestHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey) {
    headers.apikey = apiKey;
    headers.Authorization = `Bearer ${apiKey}`;
  }
  return headers;
}

async function parseAuthError(res: Response): Promise<string> {
  try {
    const body = await res.json();
    return body?.message || 'خطا در ارتباط با سرور';
  } catch {
    return 'خطا در ارتباط با سرور';
  }
}

function mapRpcUser(data: Record<string, unknown>): AuthLoginResponse {
  return {
    id: String(data.id),
    username: String(data.username),
    role: data.role as UserRole,
    isDefaultPassword: Boolean(data.isDefaultPassword),
    fullName: String(data.fullName || data.username),
    personnelCode: data.personnelCode ? String(data.personnelCode) : undefined,
    avatar: data.avatar ? String(data.avatar) : undefined,
    colorTheme: data.colorTheme ? String(data.colorTheme) : undefined,
    snowMode: data.snowMode != null ? Boolean(data.snowMode) : undefined,
    darkMode: data.darkMode != null ? Boolean(data.darkMode) : undefined,
  };
}

export async function loginWithPassword(
  username: string,
  password: string,
): Promise<AuthLoginResponse> {
  clearSessionToken();
  try {
    const res = await fetch(`${authBaseUrl()}/login`, {
      method: 'POST',
      headers: authRequestHeaders(),
      body: JSON.stringify({ username, password }),
    });
    if (res.status === 429) {
      throw new Error('تعداد تلاش‌های ورود بیش از حد مجاز است. یک دقیقه صبر کنید یا dev server را restart کنید.');
    }
    if (res.ok) {
      const data: AuthLoginResponse = await res.json();
      if (data.access_token && data.expires_at) {
        setSessionToken(data.access_token, data.expires_at);
      } else if (apiConfigured) {
        throw new Error('سرور نشست امن برنگرداند. local-api-server را بررسی کنید (LOCAL_API_JWT_SECRET).');
      }
      return data;
    }
    if (res.status !== 404) {
      throw new Error(await parseAuthError(res));
    }
  } catch (e) {
    if (e instanceof Error && !e.message.includes('fetch')) throw e;
  }

  if (apiConfigured) {
    throw new Error('اتصال به سرویس ورود برقرار نشد. dev server را با npm run dev:stack اجرا کنید.');
  }

  // fallback: RPC فقط وقتی API محلی پیکربندی نشده
  const { data, error } = await api.rpc<Record<string, unknown>>('login_app_user', {
    p_username: username,
    p_password: password,
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error('نام کاربری یا رمز عبور اشتباه است');
  return mapRpcUser(data);
}

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  try {
    const res = await fetch(`${authBaseUrl()}/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...sessionAuthHeaders() },
      // 🔒 SECURITY: user_id از session خوانده می‌شود (server-side)، نه از body.
      // این از IDOR جلوگیری می‌کند. پارامتر userId اینجا فقط برای fallback RPC استفاده می‌شود.
      body: JSON.stringify({
        current_password: currentPassword,
        new_password: newPassword,
      }),
    });
    if (res.ok) {
      // سرور پس از تغییر رمز، توکن تمیز جدید برمی‌گرداند (توکن قدیمی لغو شده).
      const body = await res.json().catch(() => ({}));
      if (body?.access_token && body?.expires_at) {
        setSessionToken(body.access_token, body.expires_at);
      }
      return;
    }
    if (res.status !== 404) throw new Error(await parseAuthError(res));
  } catch (e) {
    if (e instanceof Error && !e.message.includes('fetch')) throw e;
  }

  const { data, error } = await api.rpc<boolean>('change_app_user_password', {
    p_user_id: userId,
    p_current_password: currentPassword,
    p_new_password: newPassword,
  });
  if (error) {
    if (error.message?.includes('password too short')) {
      throw new Error('رمز عبور جدید باید حداقل ۸ کاراکتر باشد');
    }
    throw new Error(error.message);
  }
  if (!data) throw new Error('رمز عبور فعلی اشتباه است');
}

/** لغو نشست سمت سرور (best-effort) پیش از پاک‌سازی کلاینت. */
export async function logoutSession(): Promise<void> {
  try {
    await fetch(`${authBaseUrl()}/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...sessionAuthHeaders() },
    });
  } catch {
    // best-effort: حتی اگر شکست خورد، توکن کلاینت پاک می‌شود.
  }
}

export async function validateSession(): Promise<AuthLoginResponse | null> {
  const headers = { ...authRequestHeaders(), ...sessionAuthHeaders() };
  if (!headers['x-session-token']) return null;
  const res = await fetch(`${authBaseUrl()}/me`, { headers });
  if (!res.ok) {
    clearSessionToken();
    return null;
  }
  return res.json();
}

export { clearSessionToken, getSessionToken, isSessionRequiredClient } from '../utils/sessionToken';
