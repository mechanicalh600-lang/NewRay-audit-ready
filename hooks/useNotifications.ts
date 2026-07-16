/**
 * هوک اعلان‌ها — polling اعلان‌های خوانده‌نشده
 *
 * هر ۳۰ ثانیه تعداد اعلان‌های خوانده‌نشده را چک می‌کند.
 * در tab مخفی متوقف می‌شود (صرفه‌جویی CPU/باتری).
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { getUnreadCount, getNotifications, markAsRead, markAllAsRead, Notification } from '../services/notifications';

export function useNotifications(enabled: boolean) {
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchUnread = useCallback(async () => {
    if (!enabled) return;
    try {
      const count = await getUnreadCount();
      setUnreadCount(count);
    } catch {
      // سایلنت fail
    }
  }, [enabled]);

  const fetchAll = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      const list = await getNotifications(50);
      setNotifications(list);
      const count = await getUnreadCount();
      setUnreadCount(count);
    } catch {
      // سایلنت fail
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  const handleMarkAsRead = useCallback(async (id: string) => {
    try {
      await markAsRead(id);
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true, read_at: new Date().toISOString() } : n));
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch {
      // سایلنت fail
    }
  }, []);

  const handleMarkAllAsRead = useCallback(async () => {
    try {
      await markAllAsRead();
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true, read_at: new Date().toISOString() })));
      setUnreadCount(0);
    } catch {
      // سایلنت fail
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;

    fetchUnread();
    fetchAll();

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        fetchUnread();
        fetchAll();
        if (!intervalRef.current) {
          intervalRef.current = setInterval(() => {
            fetchUnread();
          }, 30000); // هر ۳۰ ثانیه
        }
      } else {
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
      }
    };

    // شروع polling
    intervalRef.current = setInterval(fetchUnread, 30000);

    document.addEventListener('visibilitychange', onVisible);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, fetchUnread, fetchAll]);

  return {
    unreadCount,
    notifications,
    loading,
    refresh: fetchAll,
    markAsRead: handleMarkAsRead,
    markAllAsRead: handleMarkAllAsRead,
  };
}
