import { useEffect, useRef } from 'react';
import type { User } from '../types';

type UnreadCounts = { messages: number; cartable: number };

/**
 * polling پیام‌ها و کارتابل — با توقف در تب غیرفعال
 */
export function useUnreadPolling(
  user: User | null | undefined,
  onChange: (counts: UnreadCounts) => void
) {
  const unreadRef = useRef({ msg: 0, cart: 0 });

  useEffect(() => {
    if (!user) return;

    const checkUpdates = async () => {
      const { getUnreadMessageCount } = await import('../services/messaging');
      const { getUnreadCartableCount } = await import('../services/cartableQueries');

      const msgCount = await getUnreadMessageCount(user.id, user.role);
      const cartCount = await getUnreadCartableCount(user);

      const changed =
        unreadRef.current.msg !== msgCount || unreadRef.current.cart !== cartCount;

      unreadRef.current = { msg: msgCount, cart: cartCount };
      if (changed) onChange({ messages: msgCount, cartable: cartCount });
    };

    checkUpdates();

    let inboxInterval: ReturnType<typeof setInterval> | null = null;
    const stopInboxPolling = () => {
      if (inboxInterval) {
        clearInterval(inboxInterval);
        inboxInterval = null;
      }
    };
    const startInboxPolling = () => {
      stopInboxPolling();
      inboxInterval = setInterval(checkUpdates, 60000);
    };
    startInboxPolling();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkUpdates();
        startInboxPolling();
      } else {
        stopInboxPolling();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const onCartableUnread = (e: Event) => {
      const delta = (e as CustomEvent<{ delta?: number }>).detail?.delta;
      if (typeof delta === 'number') {
        const next = Math.max(0, unreadRef.current.cart + delta);
        unreadRef.current.cart = next;
        onChange({ messages: unreadRef.current.msg, cartable: next });
        return;
      }
      void checkUpdates();
    };
    const onMessagesUnread = (e: Event) => {
      const delta = (e as CustomEvent<{ delta?: number }>).detail?.delta;
      if (typeof delta === 'number') {
        const next = Math.max(0, unreadRef.current.msg + delta);
        unreadRef.current.msg = next;
        onChange({ messages: next, cartable: unreadRef.current.cart });
        return;
      }
      void checkUpdates();
    };
    window.addEventListener('cartable-unread-changed', onCartableUnread);
    window.addEventListener('messages-unread-changed', onMessagesUnread);

    return () => {
      stopInboxPolling();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('cartable-unread-changed', onCartableUnread);
      window.removeEventListener('messages-unread-changed', onMessagesUnread);
    };
  }, [user, onChange]);
}
