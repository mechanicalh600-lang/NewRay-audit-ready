
import { PwaInstallButton } from './PwaInstallButton';
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Menu, X, ChevronRight, ChevronUp, LogOut, User as UserIcon, Moon, Sun, PanelRightClose, PanelRightOpen, ChevronDown, Bell, CheckCircle, Clock, AlertTriangle, FileText, MessageSquare, ArrowRight } from 'lucide-react';
import { MENU_ITEMS_CORE } from '../config/menuItemsCore';
import { UserProvider } from '../contexts/UserContext';
import { User, Note } from '../types';
import { api } from '../apiClient';
import { compareShamsiDateTime, getShamsiDate, getTime, gregorianToJalali } from '../utils';
import { requestNoteNotificationPermission, getNoteReminderPath } from '../utils/noteReminderAlert';
import { useUnreadPolling } from '../hooks/useUnreadPolling';
import { useNoteReminders } from '../hooks/useNoteReminders';
import { ShamsiDatePicker } from './ShamsiDatePicker';
import { ClockTimePicker } from './ClockTimePicker';
import { Logo } from './Logo';
import { isReportRecordsPage } from '../utils/reportModuleNavigation';
import { REPORT_MODULE_BACK_EVENT } from '../hooks/useReportModuleLayoutBack';
import { isAdminRole } from '../utils/userRoles';
import { useApp } from '../contexts/AppContext';
import { canAccessPath as checkPathAccess } from '../services/accessControl';
import { showError, showWarning, showSaveSuccess } from '../utils/feedback';
import {
  collectExpandableMenuIds,
  menuIdsToExpandForPath,
  menuTreeContainsPath,
  normalizeMenuPath,
} from '../utils/menuNavigation';

interface LayoutProps {
  children: React.ReactNode;
  user: User | null;
  onLogout: () => void;
  darkMode: boolean;
  toggleDarkMode: () => void;
}

export const Layout: React.FC<LayoutProps> = ({ children, user, onLogout, darkMode, toggleDarkMode }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false); // Mobile state
  const [isCollapsed, setIsCollapsed] = useState(false); // Desktop state
  const [expandedMenus, setExpandedMenus] = useState<string[]>([]); // Track expanded groups
  const [unreadCount, setUnreadCount] = useState(0);
  const [cartableUnreadCount, setCartableUnreadCount] = useState(0); // New State
  const [activeAlert, setActiveAlert] = useState<Note | null>(null);
  const [showSnoozePicker, setShowSnoozePicker] = useState(false);
  const [snoozeDate, setSnoozeDate] = useState('');
  const [snoozeTime, setSnoozeTime] = useState('');
  const [dynamicReportSubmenu, setDynamicReportSubmenu] = useState<any[]>([]);
  const [baseInfoMenuItem, setBaseInfoMenuItem] = useState<any>(null);
  
  // Exit Confirmation State
  const [showExitModal, setShowExitModal] = useState(false);

  // اعلان سراسری
  const [announcementModal, setAnnouncementModal] = useState<{ message: string; settingsId: string; version: number } | null>(null);

  const navigate = useNavigate();
  const location = useLocation();
  const { effectivePermissions } = useApp();
  const submenusCollapsedByUserRef = useRef(false);
  const prevNavPathRef = useRef(location.pathname);

  useEffect(() => {
    document.documentElement.style.setProperty('--app-sidebar-width', isCollapsed ? '5rem' : '16rem');
    return () => {
      document.documentElement.style.removeProperty('--app-sidebar-width');
    };
  }, [isCollapsed]);

  const canShowPath = (path?: string) => {
    if (!path || path === '#') return true;
    return checkPathAccess(effectivePermissions, path, user?.role);
  };

  const filterMenuTree = (items: any[]): any[] => {
    const out: any[] = [];
    for (const item of items) {
      if (item.submenu?.length) {
        const filteredSub = filterMenuTree(item.submenu);
        if (!filteredSub.length) continue;
        out.push({ ...item, submenu: filteredSub });
        continue;
      }
      const path = normalizeMenuPath(item.path);
      if (path && !canShowPath(path)) continue;
      out.push(item);
    }
    return out;
  };

  useEffect(() => {
    if (!user) return;
    // 🔧 FIX: admin همیشه دسترسی دارد — نیازی به انتظار effectivePermissions نیست
    if (isAdminRole(user.role)) return;
    if (effectivePermissions == null) return; // non-admin: انتظار لود permissions
    const path = location.pathname;
    if (path === '/' || path === '/settings' || path === '/login') return;
    if (!checkPathAccess(effectivePermissions, path, user.role)) {
      navigate('/', { replace: true });
    }
  }, [location.pathname, user, effectivePermissions, navigate]);

  // درخواست مجوز نوتیفیکیشن مرورگر هنگام ورود کاربر
  useEffect(() => {
    if (!user) return;
    void requestNoteNotificationPermission();
  }, [user]);
  const isLoginPage = location.pathname === '/login';

  useEffect(() => {
    if (!user || !isAdminRole(user.role)) {
      setBaseInfoMenuItem(null);
      return;
    }
    import('../config/adminMenu').then(m => setBaseInfoMenuItem(m.BASE_INFO_MENU_ITEM));
  }, [user?.role, user?.id]);

  useEffect(() => {
    if (!user) {
      setDynamicReportSubmenu([]);
      return;
    }

    const loadReportSubmenu = async () => {
      const { getActiveReportModulesForMenu } = await import('../services/reportModules');
      const { resolveReportModuleIcon } = await import('../config/reportModuleIcons');
      const { BUILTIN_REPORT_MODULES } = await import('../config/builtinReportModules');
      const modules = await getActiveReportModulesForMenu();
      const items = modules.map(m => ({
        id:
          BUILTIN_REPORT_MODULES.find(b => b.slug === m.slug)?.menuId ??
          (m.is_builtin ? m.slug.replace(/-/g, '') : `mod-${m.id}`),
        title: m.title,
        icon: resolveReportModuleIcon(m.icon),
        path: m.path,
      }));
      setDynamicReportSubmenu(items);
    };

    const handleChange = () => {
      loadReportSubmenu();
    };

    loadReportSubmenu();
    window.addEventListener('report-modules-changed', handleChange as EventListener);
    window.addEventListener('report-definitions-changed', handleChange as EventListener);
    return () => {
      window.removeEventListener('report-modules-changed', handleChange as EventListener);
      window.removeEventListener('report-definitions-changed', handleChange as EventListener);
    };
  }, [user?.id]);

  const menuItems = useMemo(() => {
    let source = MENU_ITEMS_CORE;
    if (baseInfoMenuItem) {
      const settingsIdx = source.findIndex(item => item.id === 'system-settings');
      source = [
        ...source.slice(0, settingsIdx),
        baseInfoMenuItem,
        ...source.slice(settingsIdx),
      ];
    }

    const withReports = source.map(item => {
      if (item.id !== 'reports-group' || !item.submenu) return item;
      if (dynamicReportSubmenu.length > 0) {
        return { ...item, submenu: dynamicReportSubmenu };
      }
      return item;
    });

    if (effectivePermissions != null) {
      return filterMenuTree(withReports);
    }

    return withReports.filter(item => {
      if (item.role && user?.role !== item.role && !isAdminRole(user?.role)) return false;
      return true;
    });
  }, [dynamicReportSubmenu, baseInfoMenuItem, effectivePermissions, user?.role]);

  const flattenMenuByPath = (items: any[]): { path: string; title: string }[] => {
    const out: { path: string; title: string }[] = [];
    for (const m of items) {
      const path = normalizeMenuPath(m.path);
      if (path) out.push({ path, title: m.title });
      if (m.submenu) out.push(...flattenMenuByPath(m.submenu));
    }
    return out;
  };

  const resolvePageTitle = (pathname: string) => {
    if (pathname === '/settings') return 'تنظیمات';
    const flat = flattenMenuByPath(menuItems);
    const exact = flat.find(m => m.path === pathname);
    if (exact) return exact.title;
    if (pathname.endsWith('/new')) {
      const parentPath = pathname.replace(/\/new$/, '');
      const parent = flat.find(m => m.path === parentPath);
      if (parentPath === '/work-orders') return 'ثبت درخواست کار';
      if (parent) return `ثبت جدید — ${parent.title}`;
    }
    const nested = flat.find(m => pathname.startsWith(`${m.path}/`));
    if (nested) return nested.title;
    return 'رای‌نو';
  };

  // Reset sidebar state when user logs out or logs in
  useEffect(() => {
    setExpandedMenus([]);
    setSidebarOpen(false);
  }, [user]);

  // Handle Mobile Back Button on Dashboard to confirm exit
  useEffect(() => {
    if (location.pathname === '/' && user) {
        // Push a dummy state to history to trap the back action
        window.history.pushState(null, '', window.location.href);

        const onPopState = () => {
            // When back button is pressed, push state again to stay on page and show modal
            window.history.pushState(null, '', window.location.href);
            setShowExitModal(true);
        };

        window.addEventListener('popstate', onPopState);

        return () => {
            window.removeEventListener('popstate', onPopState);
        };
    }
  }, [location.pathname, user]);

  const hasPathInSubmenu = (subs: any[], path: string): boolean => menuTreeContainsPath(subs, path);

  // باز کردن خودکار زیرمنوی مرتبط با مسیر — مگر کاربر «بستن همه» زده باشد
  useEffect(() => {
    if (prevNavPathRef.current !== location.pathname) {
      prevNavPathRef.current = location.pathname;
      submenusCollapsedByUserRef.current = false;
    }
    if (submenusCollapsedByUserRef.current) return;

    const toExpand = menuIdsToExpandForPath(menuItems, location.pathname);
    if (!toExpand.length) return;

    setExpandedMenus(prev => {
      const merged = [...new Set([...prev, ...toExpand])];
      if (merged.length === prev.length && merged.every(id => prev.includes(id))) return prev;
      return merged;
    });
  }, [location.pathname, menuItems]);

  const handleUnreadChange = useCallback(({ messages, cartable }: { messages: number; cartable: number }) => {
    setUnreadCount(messages);
    setCartableUnreadCount(cartable);
  }, []);

  useUnreadPolling(user, handleUnreadChange);
  const { forgetAlertedId } = useNoteReminders(user, setActiveAlert);

  // اعلان سراسری: بررسی و نمایش به کاربرانی که هنوز «متوجه شدم» نزده‌اند
  useEffect(() => {
    if (!user) return;

    const checkAnnouncement = async () => {
      try {
        const { data: settingsRows } = await api
          .from('app_settings')
          .select('id, announcement_active, announcement_message, announcement_version')
          .order('created_at', { ascending: true })
          .limit(1);
        const row = Array.isArray(settingsRows) ? settingsRows[0] : null;
        if (!row || !row.announcement_active || !row.announcement_message?.trim()) return;

        const currentVersion = row.announcement_version ?? 1;

        const { data: ackRows } = await api
          .from('announcement_acknowledgments')
          .select('acknowledged_version')
          .eq('user_id', user.id)
          .eq('app_settings_id', row.id)
          .limit(1);
        const ack = Array.isArray(ackRows) ? ackRows[0] : null;
        const userVersion = ack?.acknowledged_version ?? 0;

        if (currentVersion > userVersion) {
          setAnnouncementModal({
            message: row.announcement_message.trim(),
            settingsId: row.id,
            version: currentVersion,
          });
        }
      } catch (e) {
        console.error('Announcement check failed', e);
      }
    };

    checkAnnouncement();
  }, [user]);

  const handleAnnouncementAck = async () => {
    if (!announcementModal || !user) return;
    try {
      await api.from('announcement_acknowledgments').upsert(
        {
          user_id: user.id,
          app_settings_id: announcementModal.settingsId,
          acknowledged_version: announcementModal.version,
          acknowledged_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,app_settings_id' }
      );
    } catch (e) {
      console.error('Announcement ack failed', e);
      showError('خطا در ثبت. لطفاً دوباره تلاش کنید.');
    }
    setAnnouncementModal(null);
  };

  const openSnoozePicker = () => {
      if (!activeAlert) return;
      const now = new Date();
      const tomorrow = new Date(now);
      tomorrow.setDate(tomorrow.getDate() + 1);
      const { jy, jm, jd } = gregorianToJalali(tomorrow.getFullYear(), tomorrow.getMonth() + 1, tomorrow.getDate());
      setSnoozeDate(`${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`);
      setSnoozeTime(activeAlert.reminderTime || getTime());
      setShowSnoozePicker(true);
  };

  const cancelSnooze = () => {
      setShowSnoozePicker(false);
      setActiveAlert(null);
  };

  const openAlertNotes = () => {
      if (!activeAlert) return;
      navigate(getNoteReminderPath(activeAlert.id));
  };

  const alertIsPastDue = activeAlert && (() => {
      const rd = (activeAlert.reminderDate || '').trim();
      const rt = (activeAlert.reminderTime || '00:00').trim();
      if (!rd) return false;
      return compareShamsiDateTime(rd, rt, getShamsiDate(), getTime()) < 0;
  })();

  const handleGotIt = async () => {
      if (!activeAlert) return;
      try {
          forgetAlertedId(activeAlert.id);
          await api.from('personal_notes').update({ reminder_dismissed: true }).eq('id', activeAlert.id);
          setActiveAlert(null);
          setShowSnoozePicker(false);
      } catch (e) {
          console.error(e);
      }
  };

  const confirmSnooze = async () => {
      if (!activeAlert || !snoozeDate || !snoozeTime) {
          showWarning('لطفاً تاریخ و ساعت را انتخاب کنید.');
          return;
      }
      try {
          forgetAlertedId(activeAlert.id);
          await api.from('personal_notes').update({ reminder_date: snoozeDate, reminder_time: snoozeTime, reminder_dismissed: false }).eq('id', activeAlert.id);
          setShowSnoozePicker(false);
          setActiveAlert(null);
      } catch (e) {
          console.error(e);
          showError('خطا در بروزرسانی یادآوری.');
      }
  };

  const dismissAlert = () => {
      if (!activeAlert) return;
      setActiveAlert(null);
      setShowSnoozePicker(false);
  };

  const completeFromAlert = async () => {
      if (!activeAlert) return;
      try {
          forgetAlertedId(activeAlert.id);
          await api.from('personal_notes').update({ is_completed: true }).eq('id', activeAlert.id);
          setActiveAlert(null);
          setShowSnoozePicker(false);
          showSaveSuccess('یادداشت انجام شد.');
      } catch (e) {
          console.error(e);
      }
  };

  const confirmLogout = () => {
      setShowExitModal(false);
      onLogout();
  };

  const allExpandableIds = useMemo(() => collectExpandableMenuIds(menuItems), [menuItems]);

  const anySubmenuExpanded = useMemo(
    () => allExpandableIds.some(id => expandedMenus.includes(id)),
    [allExpandableIds, expandedMenus]
  );

  const navigateMenuPath = (rawPath?: string | null) => {
    const path = normalizeMenuPath(rawPath);
    if (!path) return;
    if (!canShowPath(path)) return;
    navigate(path);
    setSidebarOpen(false);
  };

  if (isLoginPage) {
    return <>{children}</>;
  }

  const getHierarchicalBackPath = (currentPath: string) => {
    if (currentPath === '/') return '/';

    // Dynamic/detail routes should go to their logical list page.
    if (currentPath.startsWith('/work-orders/')) return '/work-orders';
    if (currentPath.startsWith('/admin/')) return '/admin';
    if (currentPath.startsWith('/reports/')) return '/reports';
    if (currentPath.startsWith('/report-template-preview')) return '/';

    // If current page is a direct top-level menu item, go to dashboard.
    const directItem = menuItems.find(item => !item.submenu && item.path === currentPath);
    if (directItem) return '/';

    // If current page is inside a group, go to that group's landing page.
    const parentGroup = menuItems.find(item => item.submenu && hasPathInSubmenu(item.submenu, currentPath));
    if (parentGroup) {
      const groupLandingById: Record<string, string> = {
        'reports-group': '/',
        'base-info': '/admin',
        'system-settings': '/system-config',
        'maintenance-group': '/work-orders',
      };

      if (groupLandingById[parentGroup.id]) {
        return groupLandingById[parentGroup.id];
      }
    }

    return '/';
  };

  const handleBack = () => {
    if (location.pathname === '/report-design') {
      window.dispatchEvent(new CustomEvent('report-design-back-to-list'));
      return;
    }
    // در صفحه طراحی فرم گزارش، بازگشت = برگشت به لیست رکوردها (همان صفحه)
    if (location.pathname === '/report-form-design') {
      window.dispatchEvent(new CustomEvent('report-form-design-back-to-list'));
      return;
    }
    // در صفحه طراحی قالب گزارش، بازگشت = برگشت به لیست رکوردها (همان صفحه)
    if (location.pathname === '/report-template-design') {
      window.dispatchEvent(new CustomEvent('report-template-design-back-to-list'));
      return;
    }
    if (location.pathname === '/inspections') {
      window.dispatchEvent(new CustomEvent('inspection-module-back'));
      return;
    }
    if (isReportRecordsPage(location.pathname, menuItems)) {
      window.dispatchEvent(new CustomEvent(REPORT_MODULE_BACK_EVENT));
      return;
    }
    const targetPath = getHierarchicalBackPath(location.pathname);
    navigate(targetPath);
  };

  const isHome = location.pathname === '/';

  const toggleSubMenu = (id: string) => {
    if (isCollapsed) {
      setIsCollapsed(false);
      setExpandedMenus([id]);
    } else {
      setExpandedMenus(prev => 
        prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
      );
    }
  };

  const handleExpandAll = () => {
    submenusCollapsedByUserRef.current = false;
    setExpandedMenus(allExpandableIds);
  };

  const handleCollapseAll = () => {
    submenusCollapsedByUserRef.current = true;
    setExpandedMenus([]);
  };

  const handleToggleAllSubmenus = () => {
    if (anySubmenuExpanded) handleCollapseAll();
    else handleExpandAll();
  };

  const handleItemClick = (item: any) => {
    if (item.submenu) {
      toggleSubMenu(item.id);
      return;
    }
    navigateMenuPath(item.path);
  };

  return (
    <div className={`flex h-screen w-full overflow-hidden ${darkMode ? 'dark' : ''}`}>
      {/* اعلان سراسری */}
      {announcementModal && (
        <div className="fixed inset-0 z-[105] flex items-center justify-center bg-black/50 backdrop-blur-sm animate-fadeIn p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border-t-4 border-yellow-500">
            <div className="p-6">
              <div className="flex items-center gap-3 text-yellow-600 dark:text-yellow-400 mb-4">
                <div className="bg-yellow-100 dark:bg-yellow-900/20 p-3 rounded-full">
                  <MessageSquare className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-bold text-gray-800 dark:text-white">اعلان سراسری</h3>
              </div>
              <p className="text-gray-700 dark:text-gray-200 leading-relaxed whitespace-pre-wrap">
                {announcementModal.message}
              </p>
            </div>
            <div className="bg-gray-50 dark:bg-gray-900 p-4">
              <button
                onClick={handleAnnouncementAck}
                className="w-full py-3 bg-yellow-500 hover:bg-yellow-600 text-white font-bold rounded-xl transition flex items-center justify-center gap-2"
              >
                <CheckCircle className="w-5 h-5" />
                متوجه شدم
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Alert Modal */}
      {activeAlert && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-md p-4 animate-fadeIn overflow-y-auto">
              <div className={`bg-gradient-to-br from-amber-50 via-white to-orange-50 dark:from-amber-950/30 dark:via-gray-800 dark:to-orange-950/20 rounded-3xl shadow-2xl w-full border border-amber-200/60 dark:border-amber-700/40 ring-4 ring-amber-400/20 dark:ring-amber-500/10 my-8 ${showSnoozePicker ? 'max-w-2xl min-h-[420px] overflow-visible' : 'max-w-lg overflow-hidden'}`}>
                  <div className="absolute top-0 right-0 w-40 h-40 bg-amber-400/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none" />
                  <div className="relative p-6 overflow-visible">
                      {showSnoozePicker ? (
                          <>
                              <h3 className="font-bold text-xl text-gray-800 dark:text-white mb-6">چه زمانی دوباره یادآوری کنم؟</h3>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                  <div className="min-w-0">
                                      <ShamsiDatePicker label="تاریخ یادآوری" value={snoozeDate} onChange={setSnoozeDate} disableFuture={false} />
                                  </div>
                                  <div className="min-w-0">
                                      <ClockTimePicker label="ساعت" value={snoozeTime} onChange={setSnoozeTime} />
                                  </div>
                              </div>
                          </>
                      ) : (
                          <>
                              <div className="flex items-start gap-4">
                                  <div className="flex-shrink-0 w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-lg shadow-amber-500/30 animate-pulse">
                                      <Bell className="w-7 h-7 text-white" />
                                  </div>
                                  <div className="flex-1 min-w-0">
                                      <span className="text-amber-600 dark:text-amber-400 text-xs font-bold uppercase tracking-wider">یادآوری</span>
                                      {alertIsPastDue && (
                                          <p className="mt-1 text-xs font-bold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 rounded-lg px-2 py-1 w-fit">
                                              از زمان یادآوری گذشته است — هنگام ورود به سیستم نمایش داده شد
                                          </p>
                                      )}
                                      <h4 className="font-black text-xl text-gray-900 dark:text-white mt-1 mb-2 leading-tight">{activeAlert.title}</h4>
                                      <p className="text-gray-600 dark:text-gray-300 text-sm leading-relaxed mb-3 line-clamp-3">
                                          {activeAlert.content || 'زمان انجام این کار فرا رسیده است.'}
                                      </p>
                                      <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 text-sm font-medium bg-amber-100/50 dark:bg-amber-900/20 rounded-xl px-3 py-2 w-fit">
                                          <Clock className="w-4 h-4" />
                                          {activeAlert.reminderTime && activeAlert.reminderDate ? `${activeAlert.reminderTime} - ${activeAlert.reminderDate}` : activeAlert.reminderDate || activeAlert.reminderTime || ''}
                                      </div>
                                  </div>
                              </div>
                          </>
                      )}
                  </div>
                  <div className="p-4 flex flex-wrap gap-3 bg-gradient-to-r from-gray-50/80 to-amber-50/50 dark:from-gray-900/50 dark:to-amber-950/20 border-t border-amber-100 dark:border-amber-900/30">
                      {showSnoozePicker ? (
                          <>
                              <button onClick={() => setShowSnoozePicker(false)} className="py-3 px-4 text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-xl font-bold text-sm transition-all flex items-center gap-1">
                                  <ArrowRight className="w-4 h-4" /> برگشت
                              </button>
                              <button onClick={cancelSnooze} className="flex-1 py-3 px-4 text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-xl font-bold text-sm transition-all">
                                  انصراف
                              </button>
                              <button onClick={confirmSnooze} className="flex-1 py-3 px-4 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2">
                                  <CheckCircle className="w-5 h-5" /> تأیید
                              </button>
                          </>
                      ) : (
                          <>
                              <button
                                onClick={openAlertNotes}
                                className="w-full py-3 px-4 text-amber-800 dark:text-amber-200 bg-amber-100 dark:bg-amber-900/40 hover:bg-amber-200 dark:hover:bg-amber-800/50 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2"
                              >
                                  <FileText className="w-5 h-5" /> مشاهده در یادداشت‌های من
                              </button>
                              <button 
                                onClick={handleGotIt} 
                                className="flex-1 py-3 px-4 bg-blue-500 hover:bg-blue-600 text-white rounded-xl font-bold text-sm transition-all hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-2"
                              >
                                  متوجه شدم
                              </button>
                              <button 
                                onClick={completeFromAlert} 
                                className="flex-1 py-3 px-4 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white rounded-xl font-bold text-sm shadow-lg shadow-green-500/25 transition-all hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-2"
                              >
                                  <CheckCircle className="w-5 h-5" /> انجام شد
                              </button>
                              <button 
                                onClick={openSnoozePicker} 
                                className="flex-1 py-3 px-4 text-amber-700 dark:text-amber-300 bg-amber-100/80 dark:bg-amber-900/30 hover:bg-amber-200/80 dark:hover:bg-amber-800/40 rounded-xl font-bold text-sm transition-all hover:scale-[1.02] active:scale-[0.98]"
                              >
                                  بعدا یادآوری کن
                              </button>
                          </>
                      )}
                  </div>
              </div>
          </div>
      )}

      {/* Exit/Logout Confirmation Modal */}
      {showExitModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-fadeIn p-4">
              <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-xs overflow-hidden transform transition-all scale-100">
                  <div className="p-6 text-center">
                      <div className="w-16 h-16 bg-red-100 dark:bg-red-900/20 rounded-full flex items-center justify-center mx-auto mb-4">
                          <LogOut className="w-8 h-8 text-red-600" />
                      </div>
                      <h3 className="text-lg font-black text-gray-800 dark:text-white mb-2">خروج از حساب کاربری</h3>
                      <p className="text-sm text-gray-500 dark:text-gray-400 mb-6 leading-relaxed">
                          آیا مطمئن هستید که می‌خواهید از برنامه خارج شوید؟
                      </p>
                      <div className="flex gap-3">
                          <button 
                              onClick={() => setShowExitModal(false)} 
                              className="flex-1 py-3 text-sm font-bold text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-xl transition"
                          >
                              انصراف
                          </button>
                          <button 
                              onClick={confirmLogout} 
                              className="flex-1 py-3 text-sm font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl shadow-lg shadow-red-900/20 transition"
                          >
                              بله، خروج
                          </button>
                      </div>
                  </div>
              </div>
          </div>
      )}

      {/* Sidebar Overlay (Mobile) */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 z-40 bg-black bg-opacity-50 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`
        fixed top-0 right-0 z-50 h-full bg-white dark:bg-gray-800 shadow-xl transition-all duration-300 ease-in-out border-l dark:border-gray-700
        ${sidebarOpen ? 'translate-x-0 w-64' : 'translate-x-full w-64'}
        md:relative md:translate-x-0 md:flex-shrink-0
        ${isCollapsed ? 'md:w-20' : 'md:w-64'}
      `}>
        <div className="flex flex-col h-full">
          {/* Header */}
          <div className={`p-4 border-b border-gray-200 dark:border-gray-700 flex items-center ${isCollapsed ? 'justify-center' : 'justify-between'}`}>
            {!isCollapsed && (
              <div className="flex items-center gap-2">
                <div className="transition-transform duration-300 hover:scale-110 hover:rotate-12 cursor-default">
                  <Logo className="w-9 h-9 object-contain flex-shrink-0" />
                </div>
                <h2 className="text-xl font-bold text-primary dark:text-primary-accent whitespace-nowrap">رای‌نو</h2>
              </div>
            )}
            
            {/* Mobile Close */}
            <button onClick={() => setSidebarOpen(false)} className="md:hidden">
              <X className="w-6 h-6" />
            </button>

            <div className="hidden md:flex items-center gap-1">
              {/* Expand/Collapse Submenus */}
              {!isCollapsed && allExpandableIds.length > 0 && (
                <button
                  onClick={handleToggleAllSubmenus}
                  title={anySubmenuExpanded ? 'بستن همه' : 'باز کردن همه'}
                  aria-label={anySubmenuExpanded ? 'بستن همه زیرمنوها' : 'باز کردن همه زیرمنوها'}
                  className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 transition-colors"
                >
                  {anySubmenuExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                </button>
              )}
              {/* Sidebar Collapse Toggle */}
              <button 
                onClick={() => setIsCollapsed(!isCollapsed)} 
                className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 transition-colors"
                title={isCollapsed ? "باز کردن منو" : "بستن منو"}
              >
                {isCollapsed ? <PanelRightOpen className="w-5 h-5" /> : <PanelRightClose className="w-5 h-5" />}
              </button>
            </div>
          </div>
          
          {/* User Profile Summary */}
          <div 
            onClick={() => {
              navigate('/settings');
              setSidebarOpen(false);
            }}
            className={`
              p-4 border-b border-gray-100 dark:border-gray-700 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors group relative flex items-center gap-3
              ${isCollapsed ? 'justify-center' : ''}
            `}
            title={isCollapsed ? user?.fullName : "تنظیمات کاربری"}
          >
            <div className="w-10 h-10 min-w-[2.5rem] rounded-full bg-gray-100 dark:bg-gray-700 text-gray-500 flex items-center justify-center overflow-hidden border-2 border-gray-200 dark:border-gray-600 group-hover:border-primary transition-all shadow-sm">
               {user?.avatar ? <img src={user.avatar} alt="User" className="w-full h-full object-cover"/> : <UserIcon className="w-5 h-5" />}
            </div>
            
            {!isCollapsed && (
              <div className="overflow-hidden">
                <p className="font-medium truncate text-sm group-hover:text-primary transition-colors">{user?.fullName}</p>
                <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate">{user?.role}</p>
              </div>
            )}
          </div>

          {/* Navigation Items */}
          <nav className="flex-1 overflow-y-auto py-4 overflow-x-hidden no-scrollbar">
            {menuItems.map((item) => {
              if (item.id === 'settings') return null;
              if (effectivePermissions == null && item.role && user?.role !== item.role && !isAdminRole(user?.role)) return null;
              
              const hasSubmenu = !!item.submenu;
              const isExpanded = expandedMenus.includes(item.id);
              
              // Check if parent is active (if any child is active, including nested)
              const isParentActive = hasSubmenu && hasPathInSubmenu(item.submenu || [], location.pathname);
              const isActive = !hasSubmenu && location.pathname === item.path;
              
              // Notification Logic
              const hasMsgNotification = item.id === 'messages' && unreadCount > 0;
              const hasCartableNotification = item.id === 'inbox' && cartableUnreadCount > 0;
              
              const showBadge = hasMsgNotification || hasCartableNotification;
              const badgeCount = item.id === 'messages' ? unreadCount : cartableUnreadCount;

              return (
                <div key={item.id}>
                  <button
                    onClick={() => handleItemClick(item)}
                    title={isCollapsed ? item.title : ''}
                    className={`
                      w-full flex items-center gap-3 py-3 transition-all duration-200 relative group press-effect
                      ${isCollapsed ? 'justify-center px-2' : 'px-6 text-right justify-between'}
                      ${(isActive || isParentActive)
                        ? 'text-primary dark:text-primary-accent bg-gradient-to-l from-primary/10 to-transparent dark:from-primary/20 font-bold' 
                        : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'}
                    `}
                  >
                    {(isActive || isParentActive) && (
                      <span className="absolute right-0 top-1/2 -translate-y-1/2 h-7 w-1 rounded-l-full bg-primary dark:bg-primary-accent animate-scaleIn" />
                    )}
                    <div className="flex items-center gap-3 relative">
                        <div className="relative">
                            <item.icon className={`w-5 h-5 flex-shrink-0 transition-transform duration-200 group-hover:scale-110 ${showBadge ? 'animate-pulse' : ''} ${(isActive || isParentActive) && !isCollapsed ? 'scale-110' : ''}`} />
                            {showBadge && isCollapsed && (
                                <span className="absolute -top-1 -left-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white dark:border-gray-800"></span>
                            )}
                        </div>
                        
                        {!isCollapsed && (
                          <div className="flex items-center gap-2">
                              {/* Bold text for active item instead of side line */}
                              <span className={`text-sm truncate ${(isActive || isParentActive) ? 'font-bold' : 'font-medium'}`}>{item.title}</span>
                              {showBadge && (
                                  <span className="bg-red-500 text-white text-[10px] px-1.5 py-0.5 rounded-full animate-bounce">
                                      {badgeCount}
                                  </span>
                              )}
                          </div>
                        )}
                    </div>

                    {!isCollapsed && hasSubmenu && (
                        <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                    )}

                    {/* Tooltip for Collapsed Mode */}
                    {isCollapsed && (
                      <div className="absolute right-full mr-2 px-2 py-1 bg-gray-800 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-50 shadow-lg flex items-center gap-2">
                        {item.title}
                        {showBadge && <span className="bg-red-500 text-white px-1.5 rounded-full text-[9px]">{badgeCount}</span>}
                      </div>
                    )}
                  </button>

                  {/* Submenu Items */}
                  {!isCollapsed && hasSubmenu && isExpanded && (
                      <div className="bg-gray-50 dark:bg-black/20 overflow-hidden transition-all">
                          {item.submenu?.map(sub => {
                              if (sub.submenu) {
                                  const isSubExpanded = expandedMenus.includes(sub.id);
                                  const isSubFolderActive = hasPathInSubmenu(sub.submenu, location.pathname);
                                  return (
                                    <div key={sub.id}>
                                      <button
                                        onClick={() => {
                                          setExpandedMenus(prev =>
                                            prev.includes(sub.id) ? prev.filter(x => x !== sub.id) : [...prev, sub.id]
                                          );
                                        }}
                                        className={`
                                          w-full flex items-center gap-3 py-2.5 px-6 pr-12 text-right transition-colors justify-between
                                          ${isSubFolderActive ? 'text-primary dark:text-primary-accent' : 'text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'}
                                        `}
                                      >
                                        <div className="flex items-center gap-3">
                                          <sub.icon className="w-4 h-4" />
                                          <span className="text-xs font-medium">{sub.title}</span>
                                        </div>
                                        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isSubExpanded ? 'rotate-180' : ''}`} />
                                      </button>
                                      {isSubExpanded && (
                                        <div className="pr-4 border-r-2 border-gray-200 dark:border-gray-600 mr-2">
                                          {sub.submenu.map((nested: any) => {
                                            const isNestedActive = location.pathname === nested.path;
                                            return (
                                              <button
                                                key={nested.id}
                                                onClick={() => navigateMenuPath(nested.path)}
                                                className={`
                                                  w-full flex items-center gap-3 py-2 px-6 pr-8 text-right transition-colors
                                                  ${isNestedActive ? 'text-primary dark:text-primary-accent font-bold' : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'}
                                                `}
                                              >
                                                <nested.icon className="w-3.5 h-3.5" />
                                                <span className="text-xs">{nested.title}</span>
                                              </button>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>
                                  );
                              }
                              const isSubActive = location.pathname === sub.path;
                              return (
                                <button
                                  key={sub.id}
                                  onClick={() => navigateMenuPath(sub.path)}
                                  className={`
                                    w-full flex items-center gap-3 py-2.5 px-6 pr-12 text-right transition-colors
                                    ${isSubActive 
                                      ? 'text-primary dark:text-primary-accent font-bold' 
                                      : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'}
                                  `}
                                >
                                    <sub.icon className="w-4 h-4" />
                                    <span className="text-xs">{sub.title}</span>
                                </button>
                              );
                          })}
                      </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Footer Actions */}
          <div className="p-4 border-t border-gray-200 dark:border-gray-700 space-y-2">
             <button
              onClick={toggleDarkMode} aria-label={darkMode ? "تم روشن" : "تم تیرה"}
              title={isCollapsed ? (darkMode ? 'تم روشن' : 'تم تیره') : ''}
              className={`w-full flex items-center gap-3 py-2 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors ${isCollapsed ? 'justify-center px-2' : 'px-4'}`}
            >
              {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
              {!isCollapsed && <span className="text-sm">{darkMode ? 'تم روشن' : 'تم تیره'}</span>}
            </button>

            <button
              onClick={() => setShowExitModal(true)}
              title={isCollapsed ? 'خروج' : ''}
              className={`w-full flex items-center gap-3 py-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors ${isCollapsed ? 'justify-center px-2' : 'px-4'}`}
            >
              <LogOut className="w-5 h-5" />
              {!isCollapsed && <span className="text-sm">خروج</span>}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col h-full overflow-hidden bg-gray-50 dark:bg-gray-900 transition-all duration-300">
        <header className="bg-white/80 dark:bg-gray-800/80 backdrop-blur-md border-b border-gray-200/70 dark:border-gray-700/60 shadow-sm z-10 px-4 h-16 flex items-center justify-between flex-shrink-0 transition-all">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(true)} aria-label="باز کردن منو" className="md:hidden p-2 text-gray-600 dark:text-gray-300 press-effect rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
              <Menu className="w-6 h-6" />
            </button>
            {!isHome && (
              <button onClick={handleBack} aria-label="بازگشت" className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full transition-colors press-effect group">
                <ChevronRight className="w-6 h-6 text-gray-500 group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
              </button>
            )}
            <h1 key={location.pathname} className="text-lg font-bold text-gray-800 dark:text-white truncate animate-slideInRight">
                {resolvePageTitle(location.pathname)}
            </h1>
          </div>
          
          <div className="flex items-center gap-2">
            <PwaInstallButton />
          </div>
        </header>

        <main className="flex-1 min-h-0 overflow-y-auto px-2 md:px-3 py-4 md:py-6 no-scrollbar pb-20 md:pb-6 relative">
          <UserProvider value={user}>
            <div key={location.pathname} className="animate-fadeIn">{children}</div>
          </UserProvider>
        </main>
      </div>
    </div>
  );
};
