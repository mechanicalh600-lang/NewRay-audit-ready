/**
 * سرویس اعلان‌ها — Notification Engine
 *
 * بر اساس مانیفست معماری: مستقل از Workflow، قابل توسعه به ایمیل/پیامک.
 * فعلاً فقط درون‌برنامه‌ای (in-app).
 */
import { api } from '../apiClient';

export interface Notification {
  id: string;
  user_id: string;
  type: string;
  title: string;
  message: string;
  link?: string;
  metadata?: Record<string, unknown>;
  is_read: boolean;
  read_at?: string;
  created_at: string;
  expires_at?: string;
}

/**
 * دریافت اعلان‌های کاربر
 */
export async function getNotifications(limit = 50): Promise<Notification[]> {
  const { data, error } = await api
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data || []) as unknown as Notification[];
}

/**
 * دریافت تعداد اعلان‌های خوانده‌نشده
 */
export async function getUnreadCount(): Promise<number> {
  const { data, error } = await api.rpc('get_unread_notification_count', {
    p_user_id: null, // از session خوانده می‌شود
  });
  if (error) {
    // fallback: شمارش مستقیم
    const { count } = await api
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('is_read', false);
    return count ?? 0;
  }
  return (data as number) || 0;
}

/**
 * علامت‌گذاری یک اعلان به‌عنوان خوانده‌شده
 */
export async function markAsRead(notificationId: string): Promise<void> {
  const { error } = await api
    .from('notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('id', notificationId);
  if (error) throw error;
}

/**
 * علامت‌گذاری همه اعلان‌ها به‌عنوان خوانده‌شده
 */
export async function markAllAsRead(): Promise<void> {
  const { error } = await api
    .from('notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('is_read', false);
  if (error) throw error;
}

/**
 * ساخت اعلان جدید (برای استفاده در Workflow یا سیستم‌های دیگر)
 */
export async function createNotification(params: {
  userId: string;
  type: string;
  title: string;
  message: string;
  link?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const { error } = await api.rpc('create_notification', {
    p_user_id: params.userId,
    p_type: params.type,
    p_title: params.title,
    p_message: params.message,
    p_link: params.link || null,
    p_metadata: params.metadata || {},
    p_expires_at: null,
  });
  if (error) throw error;
}

/**
 * انواع اعلان
 */
export const NOTIFICATION_TYPES = {
  CARTABLE_NEW: 'cartable_new',
  CARTABLE_ASSIGNED: 'cartable_assigned',
  PM_OVERDUE: 'pm_overdue',
  WARRANTY_EXPIRING: 'warranty_expiring',
  LOW_STOCK: 'low_stock',
  WORK_ORDER_STATUS_CHANGE: 'work_order_status_change',
  ANNOUNCEMENT: 'announcement',
  CUSTOM: 'custom',
} as const;
