import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { NotificationContext } from '@/context/notification-context';
import type { AppNotification, ToastItem } from '@/types/notifications';

const TOAST_DURATION_MS = 5200;
const MAX_TOASTS = 4;

function buildInitialNotifications(): AppNotification[] {
  return [
    {
      id: 'notif-demo-welcome',
      kind: 'system',
      title: 'Demo workspace ready',
      message:
        'You are exploring Financer with fictional sample data. Nothing leaves this tab and changes reset on refresh.',
      createdAt: '2026-12-19T09:00:00+05:30',
      read: false,
      href: '/settings',
    },
    {
      id: 'notif-budget-entertainment',
      kind: 'budget',
      title: 'Entertainment is over budget',
      message: "You're ₹240 past the ₹1,500 limit for this period. Spending is still allowed — the backend will validate budgets later.",
      createdAt: '2026-12-18T16:30:00+05:30',
      read: false,
      href: '/budgets',
    },
  ];
}

let idCounter = 0;
function nextLocalId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>(
    buildInitialNotifications,
  );
  const timersRef = useRef<Map<string, number>>(new Map());

  const dismissToast = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
  }, []);

  const pushToast = useCallback(
    (input: Omit<ToastItem, 'id'>) => {
      const toast: ToastItem = { ...input, id: nextLocalId('toast') };
      setToasts((current) => [...current.slice(-(MAX_TOASTS - 1)), toast]);
      const timer = window.setTimeout(() => {
        setToasts((current) => current.filter((item) => item.id !== toast.id));
        timersRef.current.delete(toast.id);
      }, TOAST_DURATION_MS);
      timersRef.current.set(toast.id, timer);
    },
    [],
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const notify = useCallback((input: {
    kind: AppNotification['kind'];
    title: string;
    message: string;
    href?: string;
    createdAt?: string;
  }) => {
    const next: AppNotification = {
      id: nextLocalId('notif'),
      kind: input.kind,
      title: input.title,
      message: input.message,
      href: input.href,
      createdAt: input.createdAt ?? new Date().toISOString(),
      read: false,
    };
    setNotifications((current) => [next, ...current].slice(0, 30));
  }, []);

  const markAsRead = useCallback((id: string) => {
    setNotifications((current) =>
      current.map((item) => (item.id === id ? { ...item, read: true } : item)),
    );
  }, []);

  const markAllAsRead = useCallback(() => {
    setNotifications((current) => current.map((item) => ({ ...item, read: true })));
  }, []);

  const resetNotifications = useCallback((next?: AppNotification[]) => {
    setNotifications(next ? next.map((item) => ({ ...item })) : buildInitialNotifications());
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.read).length,
    [notifications],
  );

  const value = useMemo(
    () => ({
      toasts,
      notifications,
      unreadCount,
      pushToast,
      dismissToast,
      notify,
      markAsRead,
      markAllAsRead,
      resetNotifications,
    }),
    [
      toasts,
      notifications,
      unreadCount,
      pushToast,
      dismissToast,
      notify,
      markAsRead,
      markAllAsRead,
      resetNotifications,
    ],
  );

  return (
    <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>
  );
}
