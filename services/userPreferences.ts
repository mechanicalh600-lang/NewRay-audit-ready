import { ColorThemeId, DEFAULT_COLOR_THEME_ID, getColorTheme } from '../config/colorThemes';
import { User } from '../types';
import { sessionAuthHeaders } from '../utils/sessionToken';
import { AuthLoginResponse } from './auth';
import { api } from '../apiClient';

export interface UserUiPreferences {
  colorTheme: ColorThemeId;
  snowMode: boolean;
  darkMode: boolean;
  avatar?: string;
}

export type UserPreferencesPatch = Partial<UserUiPreferences>;

function authBaseUrl(): string {
  if (typeof window !== 'undefined') {
    return `${window.location.origin.replace(/\/$/, '')}/auth/v1`;
  }
  const url = (import.meta.env.VITE_API_URL || import.meta.env.VITE_SUPABASE_URL || '').trim();
  return `${url.replace(/\/$/, '')}/auth/v1`;
}

function normalizeTheme(id?: string | null): ColorThemeId {
  const t = (id || DEFAULT_COLOR_THEME_ID) as ColorThemeId;
  return getColorTheme(t).id;
}

export function preferencesFromAuth(data: AuthLoginResponse | User | Record<string, unknown>): UserUiPreferences {
  const d = data as Record<string, unknown>;
  return {
    colorTheme: normalizeTheme(String(d.colorTheme ?? d.color_theme ?? DEFAULT_COLOR_THEME_ID)),
    snowMode: Boolean(d.snowMode ?? d.snow_mode),
    darkMode: Boolean(d.darkMode ?? d.dark_mode),
    avatar: d.avatar ? String(d.avatar) : undefined,
  };
}

export function mergeUserWithPreferences(user: User, prefs: UserUiPreferences): User {
  return {
    ...user,
    avatar: prefs.avatar ?? user.avatar,
    colorTheme: prefs.colorTheme,
    snowMode: prefs.snowMode,
    darkMode: prefs.darkMode,
  };
}

function mapRpcUser(data: Record<string, unknown>): UserUiPreferences {
  return preferencesFromAuth(data);
}

/** ذخیره تنظیمات UI در دیتابیس */
export async function saveUserPreferences(
  userId: string,
  patch: UserPreferencesPatch,
): Promise<UserUiPreferences> {
  if (!userId) throw new Error('userId required');

  const body: Record<string, unknown> = {};
  if (patch.colorTheme !== undefined) body.color_theme = patch.colorTheme;
  if (patch.snowMode !== undefined) body.snow_mode = patch.snowMode;
  if (patch.darkMode !== undefined) body.dark_mode = patch.darkMode;
  if (patch.avatar !== undefined) body.avatar = patch.avatar;

  if (!Object.keys(body).length) {
    return preferencesFromAuth({});
  }

  try {
    const res = await fetch(`${authBaseUrl()}/preferences`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...sessionAuthHeaders() },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      const data = await res.json();
      return preferencesFromAuth(data);
    }
    if (res.status !== 404) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.message || 'خطا در ذخیره تنظیمات');
    }
  } catch (e) {
    if (e instanceof Error && !e.message.includes('fetch')) throw e;
  }

  const { data, error } = await api.rpc<Record<string, unknown>>('update_app_user_preferences', {
    p_user_id: userId,
    p_color_theme: patch.colorTheme ?? null,
    p_snow_mode: patch.snowMode ?? null,
    p_dark_mode: patch.darkMode ?? null,
    p_avatar: patch.avatar ?? null,
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error('ذخیره تنظیمات ناموفق بود');
  return mapRpcUser(data);
}

/** بارگذاری تنظیمات از /auth/v1/me */
export async function fetchUserPreferencesFromSession(): Promise<UserUiPreferences | null> {
  try {
    const res = await fetch(`${authBaseUrl()}/me`, { headers: sessionAuthHeaders() });
    if (!res.ok) return null;
    const data = await res.json();
    return preferencesFromAuth(data);
  } catch {
    return null;
  }
}

/** یک‌بار: انتقال تنظیمات localStorage به DB (اگر DB پیش‌فرض باشد) */
export async function migrateLocalPreferencesToDb(userId: string): Promise<void> {
  if (typeof window === 'undefined' || !userId) return;

  const patch: UserPreferencesPatch = {};
  const legacyTheme = localStorage.getItem(`colorTheme_${userId}`) || localStorage.getItem('colorTheme');
  if (legacyTheme) patch.colorTheme = normalizeTheme(legacyTheme);
  const snow = localStorage.getItem('snowMode');
  if (snow === 'true') patch.snowMode = true;
  const theme = localStorage.getItem('theme');
  if (theme === 'dark') patch.darkMode = true;

  if (Object.keys(patch).length) {
    try {
      await saveUserPreferences(userId, patch);
    } catch {
      /* ignore migration errors */
    }
  }
}
