import { useDataRefresh } from '../hooks/useDataRefresh';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import { useAuth } from './AuthContext';
import { waitForPushRegistration } from '../services/pwaNotifications';

const NotificationsContext = createContext(null);

function showPwaNotification(item, { native = true } = {}) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('knooviq-live-notification', { detail: item }));

  if (!native || !('Notification' in window) || Notification.permission !== 'granted') return;

  const options = {
    body: 'Open KNOOVIQ to view this update.',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: `knooviq-notif-${item.id}`,
    data: { url: '/?tab=notifications' },
  };

  if ('serviceWorker' in navigator) {
    waitForPushRegistration()
      .then((reg) => {
        if (typeof reg.showNotification === 'function') {
          return reg.showNotification('KNOOVIQ Attendance', options);
        }
        new Notification('KNOOVIQ Attendance', options);
        return undefined;
      })
      .catch(() => {
        try {
          new Notification('KNOOVIQ Attendance', options);
        } catch {
          // Ignore environments where direct Notification constructor is blocked
        }
      });
  } else {
    try {
      new Notification('KNOOVIQ Attendance', options);
    } catch {
      // Ignore
    }
  }
}

export function NotificationsProvider({ children }) {
  const { currentUserId } = useAuth();
  const [state, setState] = useState({ owner: null, notifications: [], loading: false, error: '' });
  const [notificationPermission, setNotificationPermission] = useState('unsupported');
  const request = useRef(null);
  const version = useRef(0);
  const owner = useRef(currentUserId);
  const seenIdsRef = useRef(new Set());
  const initializedForUserRef = useRef(null);
  owner.current = currentUserId;

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setNotificationPermission(Notification.permission);
    }
  }, []);

  const requestNotificationPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    try {
      const result = await Notification.requestPermission();
      setNotificationPermission(result);
      return result;
    } catch {
      return Notification.permission;
    }
  }, []);

  const refresh = useCallback(async ({ silent = false } = {}) => {
    if (!currentUserId || owner.current !== currentUserId) return;
    if (silent && request.current && !request.current.signal.aborted) return;
    const sequence = ++version.current;
    request.current?.abort();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(new Error('Loading notifications timed out. Please retry.')), 15000);
    request.current = controller;
    if (!silent) setState((old) => ({ ...old, loading: true, error: '' }));
    try {
      const res = await api.getNotifications(currentUserId, controller.signal);
      if (!res.success) throw new Error(res.error || 'Could not load notifications.');
      if (sequence === version.current && owner.current === currentUserId) {
        const list = res.data || [];
        // Seed existing IDs on first load for this user; announce any newly arrived unread items in PWA
        if (initializedForUserRef.current !== currentUserId) {
          seenIdsRef.current = new Set(list.map((n) => n.id));
          initializedForUserRef.current = currentUserId;
        } else {
          const freshUnread = list.filter((n) => !n.is_read && !seenIdsRef.current.has(n.id));
          for (const item of list) seenIdsRef.current.add(item.id);
          // Show up to 3 newest alerts to avoid flooding
          freshUnread.slice(0, 3).reverse().forEach((item) => {
            // Scheduled reminders have their own Web Push notification.
            const scheduled = item.category === 'ATTENDANCE' && /^KNOOVIQ — (Check-In|Break|Break Complete|Check-Out) Reminder$/.test(item.title);
            showPwaNotification(item, { native: !scheduled });
          });
        }
        setState({ owner: currentUserId, notifications: list, loading: false, error: '' });
      }
    } catch (error) {
      if (error.name !== 'AbortError' && sequence === version.current) {
        setState((old) => ({
          owner: currentUserId,
          notifications: old.owner === currentUserId ? old.notifications : [],
          loading: false,
          error: error.message,
        }));
      }
    } finally {
      clearTimeout(timeout);
      if (request.current === controller) request.current = null;
    }
  }, [currentUserId]);

  useEffect(() => {
    if (!currentUserId) {
      seenIdsRef.current = new Set();
      initializedForUserRef.current = null;
      setState({ owner: null, notifications: [], loading: false, error: '' });
      return;
    }
    refresh();
    const pollRefresh = () => refresh({ silent: true });
    window.addEventListener('knooviq-pwa-sync', pollRefresh);
    return () => {
      ++version.current;
      request.current?.abort();
      window.removeEventListener('knooviq-pwa-sync', pollRefresh);
    };
  }, [currentUserId, refresh]);

  useDataRefresh(() => refresh({ silent: true }), ['requests', 'attendance', 'holidays', 'employees'], { intervalMs: 5000 });

  const markAsRead = async (id) => {
    const res = await api.markNotificationRead(currentUserId, id);
    if (!res.success) throw new Error(res.error || 'Could not mark notification as read.');
    if (owner.current !== currentUserId) return;
    ++version.current;
    request.current?.abort();
    setState((old) =>
      old.owner !== currentUserId
        ? old
        : { ...old, notifications: old.notifications.map((n) => (n.id === id ? { ...n, is_read: true } : n)) }
    );
    refresh({ silent: true });
  };

  const markAllAsRead = async () => {
    const res = await api.markAllNotificationsRead(currentUserId);
    if (!res.success) throw new Error(res.error || 'Could not mark all notifications as read.');
    if (owner.current !== currentUserId) return;
    ++version.current;
    request.current?.abort();
    setState((old) =>
      old.owner !== currentUserId
        ? old
        : { ...old, notifications: old.notifications.map((n) => ({ ...n, is_read: true })) }
    );
    refresh({ silent: true });
  };

  const sendTestNotification = useCallback(async () => {
    let perm = notificationPermission;
    if (perm === 'default') {
      perm = await requestNotificationPermission();
    }
    showPwaNotification({
      id: `test-${Date.now()}`,
      title: 'KNOOVIQ PWA Alerts Active',
      message: 'Employee Check-In and Check-Out alerts will appear here automatically.',
    });
    return perm;
  }, [notificationPermission, requestNotificationPermission]);

  const notifications = state.owner === currentUserId ? state.notifications : [];
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  // Sync unread count with native OS App Icon Badge (Android, iOS 16.4+, Windows, macOS)
  useEffect(() => {
    if (typeof navigator === 'undefined') return;
    if (unreadCount > 0 && typeof navigator.setAppBadge === 'function') {
      navigator.setAppBadge(unreadCount).catch(() => {});
    } else if (typeof navigator.clearAppBadge === 'function') {
      navigator.clearAppBadge().catch(() => {});
    }
  }, [unreadCount]);

  const value = {
    notifications,
    unreadCount,
    loading: !!currentUserId && (state.owner !== currentUserId || state.loading),
    error: state.owner === currentUserId ? state.error : '',
    refresh,
    markAsRead,
    markAllAsRead,
    sendTestNotification,
    notificationPermission,
    requestNotificationPermission,
  };

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications() {
  const value = useContext(NotificationsContext);
  if (!value) throw new Error('useNotifications requires NotificationsProvider');
  return value;
}
