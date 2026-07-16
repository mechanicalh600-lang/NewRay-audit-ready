
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { getShamsiDate, getShiftRotation, getPersianDayName, toPersianDigits, formatRegisteredAt } from '../../utils';
import {
  Sun, Moon, Coffee, CalendarRange, Wrench, ClipboardCheck, Package, AlertTriangle,
  ArrowUpLeft, Inbox, MessageSquare, ShoppingCart, Clock, Settings2, X, Check,
  FileSignature, ChevronLeft, Sparkles,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../apiClient';
import { useApp } from '../../contexts/AppContext';
import { UserRole } from '../../types';
import { getUnreadCartableCount, getUnreadMessageCount } from '../../workflowStore';
import {
  DEFAULT_QUICK_ACCESS_IDS,
  DASHBOARD_QUICK_ACCESS_PAGE_KEY,
  flattenMenuForQuickAccess,
  resolveQuickAccessItems,
  type QuickAccessItem,
} from '../../config/dashboardQuickAccess';
import {
  fetchUserColumnPreferences,
  saveUserColumnPreferences,
} from '../../services/userColumnPreferences';
import { formatDbError } from '../../utils/formatDbError';
import { showError } from '../../utils/feedback';

interface WorkOrderRow {
  id: string;
  tracking_code?: string;
  equipment_name?: string;
  priority?: string;
  status?: string;
  request_date?: string;
  created_at?: string;
}

interface CartableRow {
  id: string;
  title?: string;
  module?: string;
  created_at?: string;
}

interface RequestRow {
  id: string;
  requester_name?: string;
  request_date?: string;
  status?: string;
}

const PRIORITY_LABELS: Record<string, string> = {
  CRITICAL: 'بحرانی',
  URGENT: 'فوری',
  NORMAL: 'عادی',
  LOW: 'کم',
};

const MODULE_LABELS: Record<string, string> = {
  WORK_ORDER: 'دستور کار',
  PART_REQUEST: 'درخواست قطعه',
  PURCHASE: 'درخواست خرید',
  PERMIT: 'مجوز کار',
  MESSAGE: 'پیام',
};

const MODULE_STYLES: Record<string, string> = {
  WORK_ORDER: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-200',
  PART_REQUEST: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200',
  PURCHASE: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-200',
  PERMIT: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-200',
  MESSAGE: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-200',
};

function priorityStyle(priority?: string) {
  switch (priority) {
    case 'CRITICAL':
    case 'URGENT':
      return 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-200 ring-1 ring-rose-200 dark:ring-rose-800';
    case 'LOW':
      return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
    default:
      return 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-200';
  }
}

function initials(name?: string) {
  const t = (name || '؟').trim();
  return t.slice(0, 1);
}

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useApp();
  const today = getShamsiDate();
  const dayName = getPersianDayName(today);
  const rotations = getShiftRotation(today);
  const isAdmin = user?.role === UserRole.ADMIN;

  const [stats, setStats] = useState({
    openWorkOrders: 0,
    inspections: 0,
    partRequests: 0,
    emergency: 0,
    unreadCartable: 0,
    unreadMessages: 0,
    pendingPurchases: 0,
    pendingPermits: 0,
  });
  const [loadingStats, setLoadingStats] = useState(true);
  const [recentWorkOrders, setRecentWorkOrders] = useState<WorkOrderRow[]>([]);
  const [cartableItems, setCartableItems] = useState<CartableRow[]>([]);
  const [pendingPartRequests, setPendingPartRequests] = useState<RequestRow[]>([]);
  const [pendingPurchases, setPendingPurchases] = useState<RequestRow[]>([]);
  const [loadingWidgets, setLoadingWidgets] = useState(true);

  const [quickLinkIds, setQuickLinkIds] = useState<string[]>(DEFAULT_QUICK_ACCESS_IDS);
  const [editQuickLinks, setEditQuickLinks] = useState(false);
  const [draftQuickLinkIds, setDraftQuickLinkIds] = useState<string[]>(DEFAULT_QUICK_ACCESS_IDS);
  const [savingQuickLinks, setSavingQuickLinks] = useState(false);

  const quickAccessCatalog = useMemo(
    () => flattenMenuForQuickAccess(Boolean(isAdmin)),
    [isAdmin]
  );

  const quickAccessItems = useMemo(
    () => resolveQuickAccessItems(quickLinkIds, Boolean(isAdmin)),
    [quickLinkIds, isAdmin]
  );

  const loadQuickLinks = useCallback(async () => {
    if (!user?.id) return;
    const saved = await fetchUserColumnPreferences(user.id, DASHBOARD_QUICK_ACCESS_PAGE_KEY);
    if (saved.visibleKeys.length > 0) {
      setQuickLinkIds(saved.visibleKeys);
      setDraftQuickLinkIds(saved.visibleKeys);
    }
  }, [user?.id]);

  const fetchDashboardData = useCallback(async () => {
    if (!user) return;
    setLoadingStats(true);
    setLoadingWidgets(true);
    try {
      // شمارنده‌ها در یک RPC تجمیع شده‌اند؛ در صورت خطا به کوئری‌های جداگانه برمی‌گردیم.
      const statsPromise = (async () => {
        const { data, error } = await api.rpc('get_dashboard_stats', { today_input: today });
        if (error || !data) throw error || new Error('no dashboard stats');
        const d = data as Record<string, number>;
        return {
          openWorkOrders: d.open_work_orders || 0,
          partRequests: d.part_requests || 0,
          emergency: d.emergency || 0,
          inspections: d.inspections || 0,
          pendingPurchases: d.pending_purchases || 0,
          pendingPermits: d.pending_permits || 0,
        };
      })().catch(async () => {
        const [woCountRes, prCountRes, emCountRes, pmCountRes, purchaseCountRes, permitCountRes] = await Promise.all([
          api.from('work_orders').select('id', { count: 'exact', head: true }).neq('status', 'FINISHED'),
          api.from('part_requests').select('id', { count: 'exact', head: true }).eq('status', 'PENDING'),
          api
            .from('work_orders')
            .select('id', { count: 'exact', head: true })
            .eq('work_type', 'REPAIR')
            .in('priority', ['URGENT', 'CRITICAL'])
            .neq('status', 'FINISHED'),
          api.from('pm_plans').select('id', { count: 'exact', head: true }).like('next_run_date', `%${today}%`),
          api.from('purchase_requests').select('id', { count: 'exact', head: true }).eq('status', 'PENDING'),
          api.from('work_permits').select('id', { count: 'exact', head: true }).eq('status', 'PENDING'),
        ]);
        return {
          openWorkOrders: woCountRes.count || 0,
          partRequests: prCountRes.count || 0,
          emergency: emCountRes.count || 0,
          inspections: pmCountRes.count || 0,
          pendingPurchases: purchaseCountRes.count || 0,
          pendingPermits: permitCountRes.count || 0,
        };
      });

      const [
        statsCounts,
        recentWoRes,
        cartableRes,
        partReqRes,
        purchaseReqRes,
      ] = await Promise.all([
        statsPromise,
        api
          .from('work_orders')
          .select('id, tracking_code, equipment_name, priority, status, request_date, created_at')
          .neq('status', 'FINISHED')
          .order('created_at', { ascending: false })
          .limit(5),
        api
          .from('cartable_items')
          .select('id, title, module, created_at, assignee_role, assignee_id, initiator_id, status')
          .eq('status', 'PENDING')
          .order('created_at', { ascending: false })
          .limit(20),
        api
          .from('part_requests')
          .select('id, requester_name, request_date, status')
          .eq('status', 'PENDING')
          .order('created_at', { ascending: false })
          .limit(5),
        api
          .from('purchase_requests')
          .select('id, requester_name, request_date, status')
          .eq('status', 'PENDING')
          .order('created_at', { ascending: false })
          .limit(5),
      ]);

      const [unreadCartable, unreadMessages] = await Promise.all([
        getUnreadCartableCount(user),
        getUnreadMessageCount(user.id, user.role),
      ]);

      setStats({
        ...statsCounts,
        unreadCartable,
        unreadMessages,
      });

      setRecentWorkOrders(recentWoRes.data || []);

      const myCartable = (cartableRes.data || []).filter((item: any) => {
        if (item.module === 'WORK_ORDER') return true;
        const isMyRole = item.assignee_role === user.role;
        const isMeInitiator = item.assignee_role === 'INITIATOR' && item.initiator_id === user.id;
        const isMeSpecific = item.assignee_id === user.id;
        return isMyRole || isMeInitiator || isMeSpecific;
      });
      setCartableItems(myCartable.slice(0, 5));

      setPendingPartRequests(partReqRes.data || []);
      setPendingPurchases(purchaseReqRes.data || []);
    } catch (e) {
      console.error('Error fetching dashboard data:', e);
    } finally {
      setLoadingStats(false);
      setLoadingWidgets(false);
    }
  }, [today, user]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  useEffect(() => {
    loadQuickLinks();
  }, [loadQuickLinks]);

  const quickStats = [
    {
      label: 'دستورکارهای باز',
      val: stats.openWorkOrders,
      gradient: 'bg-gradient-to-br from-orange-400 to-orange-500',
      shadow: 'shadow-orange-500/20',
      icon: Wrench,
      path: '/work-orders?status=OPEN',
    },
    {
      label: 'برنامه نت امروز',
      val: stats.inspections,
      gradient: 'bg-gradient-to-br from-cyan-400 to-cyan-600',
      shadow: 'shadow-cyan-500/20',
      icon: ClipboardCheck,
      path: '/pm-scheduler',
    },
    {
      label: 'درخواست قطعه باز',
      val: stats.partRequests,
      gradient: 'bg-gradient-to-br from-emerald-400 to-emerald-500',
      shadow: 'shadow-emerald-500/20',
      icon: Package,
      path: '/part-requests',
    },
    {
      label: 'خرابی‌های اضطراری',
      val: stats.emergency,
      gradient: 'bg-gradient-to-br from-rose-400 to-red-500',
      shadow: 'shadow-rose-500/20',
      icon: AlertTriangle,
      path: '/work-orders?priority=CRITICAL',
    },
  ];

  const summaryTiles = [
    { label: 'کارتابل جدید', val: stats.unreadCartable, icon: Inbox, path: '/inbox', color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-900/20' },
    { label: 'پیام خوانده‌نشده', val: stats.unreadMessages, icon: MessageSquare, path: '/messages', color: 'text-sky-600 bg-sky-50 dark:bg-sky-900/20' },
    { label: 'درخواست خرید', val: stats.pendingPurchases, icon: ShoppingCart, path: '/purchases', color: 'text-amber-600 bg-amber-50 dark:bg-amber-900/20' },
    { label: 'مجوز کار باز', val: stats.pendingPermits, icon: FileSignature, path: '/permits', color: 'text-violet-600 bg-violet-50 dark:bg-violet-900/20' },
  ];

  const toggleDraftLink = (id: string) => {
    setDraftQuickLinkIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 10) return prev;
      return [...prev, id];
    });
  };

  const saveQuickLinks = async () => {
    if (!user?.id || draftQuickLinkIds.length === 0) return;
    setSavingQuickLinks(true);
    try {
      await saveUserColumnPreferences(user.id, DASHBOARD_QUICK_ACCESS_PAGE_KEY, draftQuickLinkIds);
      setQuickLinkIds(draftQuickLinkIds);
      setEditQuickLinks(false);
    } catch (e) {
      showError(formatDbError(e));
    } finally {
      setSavingQuickLinks(false);
    }
  };

  const WidgetShell = ({
    title,
    subtitle,
    icon: Icon,
    accent,
    actionLabel,
    onAction,
    count,
    children,
  }: {
    title: string;
    subtitle?: string;
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
    actionLabel?: string;
    onAction?: () => void;
    count?: number;
    children: React.ReactNode;
  }) => (
    <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden flex flex-col h-full">
      <div className={`px-5 py-4 border-b border-gray-100 dark:border-gray-700 bg-gradient-to-l ${accent}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-white/80 dark:bg-gray-900/50 shadow-sm shrink-0">
              <Icon className="w-5 h-5 text-gray-700 dark:text-gray-200" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-gray-800 dark:text-white">{title}</h3>
              {subtitle && <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate">{subtitle}</p>}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {count !== undefined && (
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-white/70 dark:bg-gray-900/60 text-gray-700 dark:text-gray-200">
                {loadingWidgets ? '…' : toPersianDigits(count)}
              </span>
            )}
            {actionLabel && onAction && (
              <button
                type="button"
                onClick={onAction}
                className="text-xs font-bold text-primary hover:bg-white/60 dark:hover:bg-gray-900/40 px-2 py-1 rounded-lg transition-colors flex items-center gap-0.5"
              >
                {actionLabel}
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
      <div className="p-3 flex-1">{children}</div>
    </div>
  );

  const EmptyState = ({ text, icon: Icon = Sparkles }: { text: string; icon?: React.ComponentType<{ className?: string }> }) => (
    <div className="py-10 px-4 text-center">
      <div className="inline-flex p-3 rounded-2xl bg-gray-50 dark:bg-gray-900/60 mb-3">
        <Icon className="w-6 h-6 text-gray-300 dark:text-gray-600" />
      </div>
      <p className="text-sm text-gray-400">{text}</p>
    </div>
  );

  return (
    <div className="space-y-6 pb-20">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 border-b border-gray-200 dark:border-gray-700 pb-4">
        <div>
          <h1 className="text-2xl font-black text-gray-800 dark:text-white mb-1">داشبورد مدیریتی</h1>
          <p className="text-sm text-gray-500">خلاصه وضعیت عملیات کارخانه در یک نگاه</p>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 items-stretch">
        <div className="w-full lg:w-96 flex-shrink-0">
          <div
            onClick={() => navigate('/work-calendar')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && navigate('/work-calendar')}
            className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden flex flex-col group transition-all hover:shadow-md h-full cursor-pointer"
          >
            <div className="theme-gradient-br p-6 text-white flex justify-center items-center relative overflow-hidden">
              <div className="absolute -right-4 -top-9 opacity-10 transform rotate-12 transition-transform duration-500 group-hover:scale-110">
                <CalendarRange className="w-40 h-40" />
              </div>
              <div className="relative z-10 text-center">
                <div className="flex items-center justify-center gap-2 mb-2">
                  <div className="p-1.5 rounded-lg bg-white/20 backdrop-blur-md border border-white/30 shadow-inner">
                    <CalendarRange className="w-4 h-4 text-white" />
                  </div>
                  <h3 className="text-2xl font-black">{dayName}</h3>
                </div>
                <p className="text-xl font-bold opacity-90 tracking-wide">{toPersianDigits(today)}</p>
              </div>
            </div>

            <div className="p-4 flex-1 flex flex-col justify-evenly gap-3">
              {['A', 'B', 'C'].map((s) => {
                const shift = rotations[s];
                const type = shift?.type || '';
                let config = {
                  icon: Coffee,
                  style: 'bg-gradient-to-br from-emerald-100 to-emerald-200 dark:from-emerald-900/40 dark:to-emerald-900/10 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100',
                };
                if (type.startsWith('DAY')) {
                  config = {
                    icon: Sun,
                    style: 'bg-gradient-to-br from-amber-100 to-amber-200 dark:from-amber-900/40 dark:to-amber-900/10 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100',
                  };
                } else if (type.startsWith('NIGHT')) {
                  config = {
                    icon: Moon,
                    style: 'bg-gradient-to-br from-indigo-100 to-indigo-200 dark:from-indigo-900/40 dark:to-indigo-900/10 border-indigo-200 dark:border-indigo-800 text-indigo-900 dark:text-indigo-100',
                  };
                }
                const Icon = config.icon;
                return (
                  <div key={s} className={`relative overflow-hidden p-3 rounded-2xl border transition-all hover:scale-[1.02] hover:shadow-md ${config.style}`}>
                    <div className="relative z-10 flex items-center justify-center gap-4">
                      <div className="flex flex-col">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="p-1.5 rounded-lg bg-white/30 dark:bg-white/10 backdrop-blur-md border border-white/50 dark:border-white/20 shadow-sm">
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                          <span className="text-xs font-bold opacity-80 uppercase tracking-wider">شیفت {s}</span>
                        </div>
                        <span className="text-lg font-black tracking-tight leading-none">{shift?.label}</span>
                      </div>
                    </div>
                    <div className="absolute top-2 -right-0 opacity-40 transform rotate-12 pointer-events-none">
                      <Icon className="w-16 h-16 text-white" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
          {quickStats.map((stat, idx) => (
            <div
              key={idx}
              onClick={() => navigate(stat.path)}
              className={`relative overflow-hidden p-5 rounded-2xl shadow-lg transition-all hover:-translate-y-1 hover:shadow-xl cursor-pointer ${stat.gradient} ${stat.shadow} group`}
            >
              <div className="relative z-10">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-lg bg-white/20 backdrop-blur-md border border-white/30 shadow-inner">
                      <stat.icon className="w-4 h-4 text-white" />
                    </div>
                    <p className="text-sm text-white/90 font-bold opacity-90">{stat.label}</p>
                  </div>
                  <div className="bg-white/20 p-2 rounded-full opacity-0 group-hover:opacity-100 transition-opacity">
                    <ArrowUpLeft className="w-5 h-5 text-white" />
                  </div>
                </div>
                <p className="text-4xl font-black text-white tracking-tight">
                  {loadingStats ? '...' : toPersianDigits(stat.val)}
                </p>
              </div>
              <div className="absolute top-2 -left-4 opacity-10 rotate-12 transition-transform duration-500 group-hover:scale-110 group-hover:rotate-6">
                <stat.icon className="w-32 h-32 text-white" />
              </div>
              <div className="absolute top-0 right-0 -mt-4 -mr-4 w-24 h-24 bg-white opacity-10 blur-3xl rounded-full" />
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {summaryTiles.map((tile) => (
          <button
            key={tile.label}
            type="button"
            onClick={() => navigate(tile.path)}
            className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4 text-right hover:shadow-md transition-all flex items-center justify-between gap-3"
          >
            <div>
              <p className="text-xs text-gray-500 mb-1">{tile.label}</p>
              <p className="text-2xl font-black text-gray-800 dark:text-white">
                {loadingStats ? '…' : toPersianDigits(tile.val)}
              </p>
            </div>
            <div className={`p-2.5 rounded-xl ${tile.color}`}>
              <tile.icon className="w-5 h-5" />
            </div>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <WidgetShell
          title="آخرین دستورکارهای باز"
          subtitle="۵ مورد اخیر در صف رسیدگی"
          icon={Wrench}
          accent="from-orange-50 to-white dark:from-orange-950/20 dark:to-gray-800"
          count={recentWorkOrders.length}
          actionLabel="همه"
          onAction={() => navigate('/work-orders?status=OPEN')}
        >
          {loadingWidgets ? (
            <EmptyState text="در حال بارگذاری..." icon={Clock} />
          ) : recentWorkOrders.length === 0 ? (
            <EmptyState text="دستورکار بازی ثبت نشده" icon={Wrench} />
          ) : (
            <div className="space-y-2">
              {recentWorkOrders.map((wo) => (
                <button
                  key={wo.id}
                  type="button"
                  onClick={() => navigate('/work-orders')}
                  className="w-full text-right p-3 rounded-xl border border-gray-100 dark:border-gray-700/80 bg-gray-50/50 dark:bg-gray-900/30 hover:border-orange-200 dark:hover:border-orange-800 hover:shadow-md hover:-translate-y-0.5 transition-all group"
                >
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-orange-100 dark:bg-orange-900/40 text-orange-600 dark:text-orange-300 shrink-0 group-hover:scale-105 transition-transform">
                      <Wrench className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300">
                          {wo.tracking_code || 'بدون کد'}
                        </span>
                        {wo.priority && (
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${priorityStyle(wo.priority)}`}>
                            {PRIORITY_LABELS[wo.priority] || wo.priority}
                          </span>
                        )}
                      </div>
                      <p className="font-bold text-sm text-gray-800 dark:text-gray-100 truncate">
                        {wo.equipment_name || 'بدون تجهیز'}
                      </p>
                      <p className="text-xs text-gray-500 mt-1.5 flex items-center gap-1">
                        <Clock className="w-3 h-3 shrink-0" />
                        {wo.request_date || formatRegisteredAt(wo.created_at)}
                      </p>
                    </div>
                    <ChevronLeft className="w-4 h-4 text-gray-300 group-hover:text-primary shrink-0 mt-1 transition-colors" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </WidgetShell>

        <WidgetShell
          title="کارتابل من"
          subtitle="کارهای در انتظار اقدام شما"
          icon={Inbox}
          accent="from-indigo-50 to-white dark:from-indigo-950/20 dark:to-gray-800"
          count={cartableItems.length}
          actionLabel="همه"
          onAction={() => navigate('/inbox')}
        >
          {loadingWidgets ? (
            <EmptyState text="در حال بارگذاری..." icon={Clock} />
          ) : cartableItems.length === 0 ? (
            <EmptyState text="آیتم در انتظاری در کارتابل نیست" icon={Inbox} />
          ) : (
            <div className="space-y-2">
              {cartableItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate('/inbox')}
                  className="w-full text-right p-3 rounded-xl border border-gray-100 dark:border-gray-700/80 bg-gray-50/50 dark:bg-gray-900/30 hover:border-indigo-200 dark:hover:border-indigo-800 hover:shadow-md hover:-translate-y-0.5 transition-all group"
                >
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-300 shrink-0">
                      <Inbox className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full mb-1.5 ${MODULE_STYLES[item.module || ''] || 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'}`}>
                        {MODULE_LABELS[item.module || ''] || item.module || 'فرآیند'}
                      </span>
                      <p className="font-bold text-sm text-gray-800 dark:text-gray-100 line-clamp-2 leading-snug">
                        {item.title || 'بدون عنوان'}
                      </p>
                      <p className="text-xs text-gray-500 mt-1.5 flex items-center gap-1">
                        <Clock className="w-3 h-3 shrink-0" />
                        {formatRegisteredAt(item.created_at)}
                      </p>
                    </div>
                    <ChevronLeft className="w-4 h-4 text-gray-300 group-hover:text-primary shrink-0 mt-1 transition-colors" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </WidgetShell>

        <WidgetShell
          title="درخواست‌های در انتظار"
          subtitle="قطعه و خرید — نیازمند بررسی"
          icon={Package}
          accent="from-emerald-50 to-white dark:from-emerald-950/20 dark:to-gray-800"
          count={pendingPartRequests.length + pendingPurchases.length}
          actionLabel="قطعه"
          onAction={() => navigate('/part-requests')}
        >
          {loadingWidgets ? (
            <EmptyState text="در حال بارگذاری..." icon={Clock} />
          ) : pendingPartRequests.length === 0 && pendingPurchases.length === 0 ? (
            <EmptyState text="درخواست در انتظاری نیست" icon={Package} />
          ) : (
            <div className="space-y-2">
              {pendingPartRequests.map((req) => (
                <button
                  key={`part-${req.id}`}
                  type="button"
                  onClick={() => navigate('/part-requests')}
                  className="w-full text-right p-3 rounded-xl border border-gray-100 dark:border-gray-700/80 bg-gray-50/50 dark:bg-gray-900/30 hover:border-emerald-200 dark:hover:border-emerald-800 hover:shadow-md hover:-translate-y-0.5 transition-all group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-200 flex items-center justify-center font-bold text-sm shrink-0">
                      {initials(req.requester_name)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <Package className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">درخواست قطعه</span>
                      </div>
                      <p className="text-sm font-bold text-gray-800 dark:text-gray-100 truncate">{req.requester_name || '—'}</p>
                      <p className="text-xs text-gray-500 mt-0.5">{req.request_date || '—'}</p>
                    </div>
                    <ChevronLeft className="w-4 h-4 text-gray-300 group-hover:text-primary shrink-0 transition-colors" />
                  </div>
                </button>
              ))}
              {pendingPurchases.map((req) => (
                <button
                  key={`pur-${req.id}`}
                  type="button"
                  onClick={() => navigate('/purchases')}
                  className="w-full text-right p-3 rounded-xl border border-gray-100 dark:border-gray-700/80 bg-gray-50/50 dark:bg-gray-900/30 hover:border-amber-200 dark:hover:border-amber-800 hover:shadow-md hover:-translate-y-0.5 transition-all group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-200 flex items-center justify-center font-bold text-sm shrink-0">
                      {initials(req.requester_name)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <ShoppingCart className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span className="text-xs font-bold text-amber-700 dark:text-amber-300">درخواست خرید</span>
                      </div>
                      <p className="text-sm font-bold text-gray-800 dark:text-gray-100 truncate">{req.requester_name || '—'}</p>
                      <p className="text-xs text-gray-500 mt-0.5">{req.request_date || '—'}</p>
                    </div>
                    <ChevronLeft className="w-4 h-4 text-gray-300 group-hover:text-primary shrink-0 transition-colors" />
                  </div>
                </button>
              ))}
              {pendingPurchases.length > 0 && (
                <button
                  type="button"
                  onClick={() => navigate('/purchases')}
                  className="w-full mt-1 py-2 text-xs font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-900/20 rounded-lg transition-colors"
                >
                  مشاهده همه درخواست‌های خرید
                </button>
              )}
            </div>
          )}
        </WidgetShell>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-gray-800 dark:text-white">دسترسی سریع</h3>
          <button
            type="button"
            onClick={() => {
              setDraftQuickLinkIds(quickLinkIds);
              setEditQuickLinks(true);
            }}
            className="flex items-center gap-1.5 text-xs font-bold text-primary hover:bg-primary/5 px-3 py-1.5 rounded-lg transition-colors"
          >
            <Settings2 className="w-4 h-4" />
            ویرایش
          </button>
        </div>

        {quickAccessItems.length === 0 ? (
          <EmptyState text="میانبری انتخاب نشده — روی ویرایش بزنید" />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
            {quickAccessItems.map((item: QuickAccessItem) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.path)}
                className="flex flex-col items-center gap-2 p-4 rounded-xl border border-gray-100 dark:border-gray-700 hover:border-primary/30 hover:bg-primary/5 transition-all group"
              >
                <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-gray-900 text-primary group-hover:scale-105 transition-transform">
                  <item.icon className="w-5 h-5" />
                </div>
                <span className="text-xs font-bold text-gray-700 dark:text-gray-200 text-center leading-tight">{item.title}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {editQuickLinks && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 w-full max-w-lg rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
              <h3 className="font-bold text-gray-800 dark:text-white">انتخاب دسترسی سریع</h3>
              <button type="button" onClick={() => setEditQuickLinks(false)} className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 max-h-[60vh] overflow-y-auto space-y-1">
              <p className="text-xs text-gray-500 mb-3">حداکثر ۱۰ مورد — {toPersianDigits(draftQuickLinkIds.length)} مورد انتخاب شده</p>
              {quickAccessCatalog.map((item) => {
                const selected = draftQuickLinkIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleDraftLink(item.id)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border text-right transition-colors ${
                      selected
                        ? 'border-primary bg-primary/5'
                        : 'border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/40'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <item.icon className="w-4 h-4 text-primary shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-gray-800 dark:text-gray-100 truncate">{item.title}</p>
                        {item.group && <p className="text-[10px] text-gray-400 truncate">{item.group}</p>}
                      </div>
                    </div>
                    {selected && <Check className="w-4 h-4 text-primary shrink-0" />}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-gray-100 dark:border-gray-700">
              <button
                type="button"
                onClick={() => setEditQuickLinks(false)}
                className="px-4 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-600"
              >
                انصراف
              </button>
              <button
                type="button"
                disabled={savingQuickLinks || draftQuickLinkIds.length === 0}
                onClick={saveQuickLinks}
                className="px-4 py-2 text-sm rounded-xl bg-primary text-white font-bold disabled:opacity-50"
              >
                {savingQuickLinks ? 'ذخیره...' : 'ذخیره'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;
