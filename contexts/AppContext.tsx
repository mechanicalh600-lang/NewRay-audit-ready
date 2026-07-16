import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';

import { User } from '../types';

import { getShamsiDate, getTime, getPublicIp } from '../utils';

import { api, apiConfigured } from '../apiClient';

import { getSessionToken, isSessionRequiredClient, clearSessionToken } from '../utils/sessionToken';
import { validateSession, logoutSession } from '../services/auth';

import { ColorThemeId, DEFAULT_COLOR_THEME_ID } from '../config/colorThemes';

import { applyColorTheme } from '../utils/colorTheme';

import {

  fetchUserPreferencesFromSession,

  mergeUserWithPreferences,

  migrateLocalPreferencesToDb,

  preferencesFromAuth,

  saveUserPreferences,

  UserPreferencesPatch,

} from '../services/userPreferences';

import { canAccessPath as checkPathAccess, loadEffectivePermissions } from '../services/accessControl';
import { isAdminRole } from '../utils/userRoles';



export interface AppContextValue {

  user: User | null;

  darkMode: boolean;

  setDarkMode: (v: boolean) => void;

  snowMode: boolean;

  setSnowMode: (v: boolean) => void;

  colorThemeId: ColorThemeId;

  setColorThemeId: (id: ColorThemeId) => void;

  showSplash: boolean;

  autoLogoutModal: { minutes: number } | null;

  setAutoLogoutModal: (v: { minutes: number } | null) => void;

  /** هشدار قبل از auto-logout — ۶۰ ثانیه فرصت */
  logoutWarning: boolean;

  setLogoutWarning: (v: boolean) => void;

  logoutCountdown: number;

  extendSession: () => void;

  handleLogin: (newUser: User) => Promise<void>;

  handleLogout: (isAuto?: boolean) => Promise<void>;

  handleUpdateUser: (updatedUser: User) => Promise<void>;

  /** null = دسترسی کامل (ادمین یا گروه بدون محدودیت) */
  effectivePermissions: string[] | null;

  /** نشست API برای واکشی داده آماده است */
  apiSessionReady: boolean;

  canAccessPath: (path: string) => boolean;

  reloadPermissions: () => Promise<void>;

}



const AppContext = createContext<AppContextValue | null>(null);



function readCachedUser(): User | null {

  try {

    const saved = localStorage.getItem('currentUser');

    const parsed = saved ? (JSON.parse(saved) as User) : null;

    if (parsed && !getSessionToken()) {
      if (isSessionRequiredClient() || apiConfigured) {
        localStorage.removeItem('currentUser');
        return null;
      }
    }

    return parsed;

  } catch {

    localStorage.removeItem('currentUser');

    return null;

  }

}



function applyUiPreferences(prefs: { colorTheme?: string; snowMode?: boolean; darkMode?: boolean }) {

  const themeId = (prefs.colorTheme || DEFAULT_COLOR_THEME_ID) as ColorThemeId;

  applyColorTheme(themeId);

  if (prefs.darkMode) document.documentElement.classList.add('dark');

  else document.documentElement.classList.remove('dark');

}



export function AppProvider({ children }: { children: React.ReactNode }) {

  const cachedUser = readCachedUser();

  const [showSplash, setShowSplash] = useState(true);

  // 🔔 auto-logout warning — ۶۰ ثانیه قبل از logout، هشدار نمایش داده می‌شود
  const [logoutWarning, setLogoutWarning] = useState(false);
  const warningTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const logoutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [logoutCountdown, setLogoutCountdown] = useState(60);

  const [inactivityLimit, setInactivityLimit] = useState(300000);
  const [autoLogoutModal, setAutoLogoutModal] = useState<{ minutes: number } | null>(null);

  const prefsSyncedRef = useRef(false);
  const sessionValidatedRef = useRef(false);

  const [apiSessionReady, setApiSessionReady] = useState(
    () => !apiConfigured || Boolean(getSessionToken())
  );

  const [darkMode, setDarkModeState] = useState<boolean>(() => cachedUser?.darkMode ?? localStorage.getItem('theme') === 'dark');

  const [snowMode, setSnowModeState] = useState<boolean>(() => cachedUser?.snowMode ?? localStorage.getItem('snowMode') === 'true');

  const [colorThemeId, setColorThemeIdState] = useState<ColorThemeId>(() =>
    (cachedUser?.colorTheme as ColorThemeId) || DEFAULT_COLOR_THEME_ID
  );

  const [user, setUser] = useState<User | null>(cachedUser);
  const [effectivePermissions, setEffectivePermissions] = useState<string[] | null>(null);

  /** نشست API را با سرور تأیید کن — توکن منقضی/نامعتبر → خروج */
  useEffect(() => {
    if (!apiConfigured) {
      setApiSessionReady(true);
      return;
    }

    const token = getSessionToken();
    if (!token) {
      setApiSessionReady(false);
      return;
    }

    if (!user?.id) {
      setApiSessionReady(true);
      return;
    }

    if (sessionValidatedRef.current) return;

    sessionValidatedRef.current = true;
    validateSession()
      .then((valid) => {
        if (valid) {
          setApiSessionReady(true);
          return;
        }
        clearSessionToken();
        localStorage.removeItem('currentUser');
        localStorage.removeItem('lastActivityTime');
        setUser(null);
        setEffectivePermissions(null);
        setApiSessionReady(false);
        prefsSyncedRef.current = false;
        sessionValidatedRef.current = false;
      })
      .catch(() => {
        sessionValidatedRef.current = false;
      });
  }, [user?.id]);

  /** 401 مربوط به نشست → خروج */
  useEffect(() => {
    const onUnauthorized = (ev: Event) => {
      if (!user) return;
      const detail = String((ev as CustomEvent<string>).detail || '');
      if (!detail.includes('نشست') && !detail.includes('وارد شوید')) return;

      clearSessionToken();
      localStorage.removeItem('currentUser');
      localStorage.removeItem('lastActivityTime');
      setUser(null);
      setEffectivePermissions(null);
      setApiSessionReady(false);
      prefsSyncedRef.current = false;
      sessionValidatedRef.current = false;
    };
    window.addEventListener('api-unauthorized', onUnauthorized);
    return () => window.removeEventListener('api-unauthorized', onUnauthorized);
  }, [user]);



  const syncUserCache = useCallback((next: User) => {

    setUser(next);

    localStorage.setItem('currentUser', JSON.stringify(next));

  }, []);



  const reloadPermissions = useCallback(async () => {

    if (!user?.id) {

      setEffectivePermissions(null);

      return;

    }

    try {

      const perms = await loadEffectivePermissions(user.id);

      setEffectivePermissions(perms);

    } catch (e) {

      console.warn('Failed to load permissions:', e);

      setEffectivePermissions(null);

    }

  }, [user?.id]);



  const canAccessPathFn = useCallback(

    (path: string) => checkPathAccess(effectivePermissions, path, user?.role),

    [effectivePermissions, user?.role]

  );



  const persistPreferences = useCallback(async (userId: string, patch: UserPreferencesPatch) => {

    try {

      const prefs = await saveUserPreferences(userId, patch);

      setUser((prev) => {

        if (!prev || prev.id !== userId) return prev;

        const merged = mergeUserWithPreferences(prev, prefs);

        localStorage.setItem('currentUser', JSON.stringify(merged));

        return merged;

      });

      return prefs;

    } catch (e) {

      console.warn('Failed to save user preferences:', e);

      return null;

    }

  }, []);



  const setColorThemeId = useCallback((id: ColorThemeId) => {

    setColorThemeIdState(id);

    applyColorTheme(id);

    if (user?.id) void persistPreferences(user.id, { colorTheme: id });

  }, [user?.id, persistPreferences]);



  const setSnowMode = useCallback((v: boolean) => {

    setSnowModeState(v);

    localStorage.setItem('snowMode', String(v));

    if (user?.id) void persistPreferences(user.id, { snowMode: v });

  }, [user?.id, persistPreferences]);



  const setDarkMode = useCallback((v: boolean) => {

    setDarkModeState(v);

    localStorage.setItem('theme', v ? 'dark' : 'light');

    if (user?.id) void persistPreferences(user.id, { darkMode: v });

  }, [user?.id, persistPreferences]);



  useEffect(() => {

    applyColorTheme(colorThemeId);

  }, [colorThemeId]);



  useEffect(() => {

    if (darkMode) {

      document.documentElement.classList.add('dark');

    } else {

      document.documentElement.classList.remove('dark');

    }

  }, [darkMode]);



  useEffect(() => {

    if (!user?.id) {

      prefsSyncedRef.current = false;

      return;

    }

    if (prefsSyncedRef.current) return;

    prefsSyncedRef.current = true;



    (async () => {

      await migrateLocalPreferencesToDb(user.id);

      const fromSession = await fetchUserPreferencesFromSession();

      const prefs = fromSession || preferencesFromAuth(user);

      setColorThemeIdState(prefs.colorTheme);

      setSnowModeState(prefs.snowMode);

      setDarkModeState(prefs.darkMode);

      applyUiPreferences(prefs);

      setUser((prev) => {
        if (!prev) return prev;
        const merged = mergeUserWithPreferences(prev, prefs);
        localStorage.setItem('currentUser', JSON.stringify(merged));
        return merged;
      });

    })();

  }, [user?.id]);



  const safeInsertSystemLog = useCallback(async (payload: Record<string, unknown>) => {

    try {

      // 🔧 FIX: تبدیل payload قدیمی به schema جدید system_logs
      // schema قدیمی: user_id, user_name, personnel_code, action, details, ip_address
      // schema جدید: level, module, message, context, trace_id, user_id, created_at
      const newPayload: Record<string, unknown> = {
        level: 'INFO',
        module: 'auth',
        message: String(payload.action || payload.details || 'log'),
        context: {
          user_name: payload.user_name,
          personnel_code: payload.personnel_code,
          action: payload.action,
          details: payload.details,
          ip_address: payload.ip_address,
        },
      };
      if (payload.user_id) newPayload.user_id = String(payload.user_id);

      const { error } = await api.from('system_logs').insert([newPayload]);

      if (!error) return;

      // fallback: اگر باز هم خطا داد، نادیده بگیر
      console.warn('System log insert error:', error.message);

    } catch (e) {

      console.warn('System log insert skipped:', e);

    }

  }, []);



  const fetchSessionTimeout = useCallback(async () => {

    try {

      const { data, error } = await api

        .from('app_settings')

        .select('session_timeout_minutes, org_logo')

        .order('created_at', { ascending: true })

        .limit(1);

      if (error) throw error;

      const row = Array.isArray(data) ? data[0] : null;

      if (row && row.session_timeout_minutes) {

        setInactivityLimit(row.session_timeout_minutes * 60000);

      }

      if (row?.org_logo && user && String(user.username || '').toLowerCase() === 'admin' && !user.avatar) {

        const next = { ...user, avatar: row.org_logo };

        syncUserCache(next);

        void persistPreferences(user.id, { avatar: row.org_logo });

      }

    } catch {

      console.warn('Failed to fetch settings, using defaults.');

    }

  }, [user, syncUserCache, persistPreferences]);



  useEffect(() => {

    fetchSessionTimeout();

    const interval = setInterval(fetchSessionTimeout, 120000);

    return () => clearInterval(interval);

  }, [fetchSessionTimeout]);



  useEffect(() => {

    const onVisibilityChange = () => {

      if (document.visibilityState === 'visible') fetchSessionTimeout();

    };

    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => document.removeEventListener('visibilitychange', onVisibilityChange);

  }, [fetchSessionTimeout]);



  const handleLogout = useCallback(async (isAuto = false) => {

    if (user) {

      // لغو نشست سمت سرور (best-effort) پیش از هر چیز.
      await logoutSession();

      const ip = await getPublicIp();

      await safeInsertSystemLog({

        user_id: user.id,

        user_name: user.fullName,

        personnel_code: user.personnelCode || '---',

        action: isAuto ? 'خروج خودکار (عدم فعالیت)' : 'خروج از سیستم',

        ip_address: ip,

        details: `Logout Time: ${getShamsiDate()} ${getTime()}`,

      });

    }

    localStorage.removeItem('currentUser');

    localStorage.removeItem('lastActivityTime');

    clearSessionToken();

    setUser(null);

    setEffectivePermissions(null);

    setApiSessionReady(false);

    prefsSyncedRef.current = false;

    sessionValidatedRef.current = false;

    if (isAuto) setAutoLogoutModal({ minutes: Math.round(inactivityLimit / 60000) });

  }, [user, inactivityLimit, safeInsertSystemLog]);

  // تابع لغو هشدار و تمدید نشست
  const extendSession = useCallback(() => {
    setLogoutWarning(false);
    setLogoutCountdown(60);
    if (warningTimerRef.current) { clearTimeout(warningTimerRef.current); warningTimerRef.current = null; }
    if (countdownRef.current) { clearInterval(countdownRef.current); countdownRef.current = null; }
    localStorage.setItem('lastActivityTime', Date.now().toString());
    if (logoutTimerRef.current) clearTimeout(logoutTimerRef.current);
    logoutTimerRef.current = setTimeout(() => handleLogout(true), inactivityLimit);
  }, [handleLogout, inactivityLimit]);

  const hasCheckedInitialLoadRef = useRef(false);

  useEffect(() => {

    if (!user) return;

    if (!hasCheckedInitialLoadRef.current) {

      hasCheckedInitialLoadRef.current = true;

      localStorage.setItem('lastActivityTime', Date.now().toString());

      return;

    }

    const lastActivity = localStorage.getItem('lastActivityTime');

    if (lastActivity) {

      const diff = Date.now() - parseInt(lastActivity, 10);

      if (diff > inactivityLimit) handleLogout(true);

    }

  }, [user, inactivityLimit, handleLogout]);



  useEffect(() => {

    // splash فقط به‌اندازهٔ mount اولیهٔ React نگه داشته می‌شود (نه delay بازاری).
    // قبلاً ۱.۸-۲.۸ ثانیه تأخیر مصنوعی بود که تجربهٔ کاربر را کند می‌کرد.
    const t = setTimeout(() => setShowSplash(false), 500);

    return () => clearTimeout(t);

  }, []);



  const resetInactivityTimer = useCallback(() => {

    if (!user) return;

    localStorage.setItem('lastActivityTime', Date.now().toString());

    // پاک کردن تایمرهای قبلی
    if (logoutTimerRef.current) clearTimeout(logoutTimerRef.current);
    if (warningTimerRef.current) clearTimeout(warningTimerRef.current);
    if (countdownRef.current) clearInterval(countdownRef.current);

    // 🔔 تایمر هشدار — ۶۰ ثانیه قبل از logout
    const warningDelay = Math.max(0, inactivityLimit - 60000);
    warningTimerRef.current = setTimeout(() => {
      setLogoutWarning(true);
      setLogoutCountdown(60);
      // countdown
      countdownRef.current = setInterval(() => {
        setLogoutCountdown((prev) => {
          if (prev <= 1) {
            if (countdownRef.current) clearInterval(countdownRef.current);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }, warningDelay);

    // تایمر logout نهایی
    logoutTimerRef.current = setTimeout(() => {
      setLogoutWarning(false);
      handleLogout(true);
    }, inactivityLimit);

  }, [user, handleLogout, inactivityLimit]);



  useEffect(() => {

    if (!user) return;

    const events = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart'];

    const handler = () => resetInactivityTimer();

    events.forEach((e) => document.addEventListener(e, handler));

    resetInactivityTimer();

    return () => {

      events.forEach((e) => document.removeEventListener(e, handler));

      if (logoutTimerRef.current) clearTimeout(logoutTimerRef.current);

    };

  }, [user, resetInactivityTimer]);



  const handleLogin = useCallback(async (newUser: User) => {

    const prefs = preferencesFromAuth(newUser);

    const merged = mergeUserWithPreferences(newUser, prefs);

    setColorThemeIdState(prefs.colorTheme);

    setSnowModeState(prefs.snowMode);

    setDarkModeState(prefs.darkMode);

    applyUiPreferences(prefs);

    syncUserCache(merged);

    prefsSyncedRef.current = true;

    setApiSessionReady(!apiConfigured || Boolean(getSessionToken()));

    sessionValidatedRef.current = false;

    localStorage.setItem('lastActivityTime', Date.now().toString());

    await migrateLocalPreferencesToDb(newUser.id);

    const ip = await getPublicIp();

    await safeInsertSystemLog({

      user_id: newUser.id,

      user_name: newUser.fullName,

      personnel_code: newUser.personnelCode || (newUser.username === 'admin' ? '9999' : '0000'),

      action: 'ورود به سیستم',

      ip_address: ip,

      details: `Role: ${newUser.role}`,

    });

    try {

      const perms = await loadEffectivePermissions(newUser.id);

      setEffectivePermissions(perms);

    } catch {

      setEffectivePermissions(null);

    }

  }, [safeInsertSystemLog, syncUserCache]);



  useEffect(() => {

    if (user?.id) void reloadPermissions();

    else setEffectivePermissions(null);

  }, [user?.id, reloadPermissions]);



  useEffect(() => {

    const handler = () => { void reloadPermissions(); };

    window.addEventListener('permissions-changed', handler);

    return () => window.removeEventListener('permissions-changed', handler);

  }, [reloadPermissions]);



  const handleUpdateUser = useCallback(async (updatedUser: User) => {

    syncUserCache(updatedUser);

    if (updatedUser.avatar !== undefined && updatedUser.id) {

      await persistPreferences(updatedUser.id, { avatar: updatedUser.avatar });

    }

  }, [syncUserCache, persistPreferences]);



  const value: AppContextValue = {

    user,

    darkMode,

    setDarkMode,

    snowMode,

    setSnowMode,

    colorThemeId,

    setColorThemeId,

    showSplash,

    autoLogoutModal,

    setAutoLogoutModal,

    logoutWarning,

    setLogoutWarning,

    logoutCountdown,

    extendSession,

    handleLogin,

    handleLogout,

    handleUpdateUser,

    effectivePermissions,

    apiSessionReady,

    canAccessPath: canAccessPathFn,

    reloadPermissions,

  };



  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;

}



export function useApp(): AppContextValue {

  const ctx = useContext(AppContext);

  if (!ctx) throw new Error('useApp must be used within AppProvider');

  return ctx;

}

