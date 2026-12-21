import { createContext, useContext } from 'react';

import type {
  AppNotification,
  AppNotificationKind,
  ToastItem,
  ToastTone,
} from '@/types/notifications';

export interface ToastInput {
  tone: ToastTone;
  title: string;
  message?: string;
}

export interface NotificationInput {
  kind: AppNotificationKind;
  title: string;
  message: string;
  href?: string;
  createdAt?: string;
}

export interface NotificationContextValue {
  toasts: ToastItem[];
  notifications: AppNotification[];
  unreadCount: number;
  pushToast: (input: ToastInput) => void;
  dismissToast: (id: string) => void;
  notify: (input: NotificationInput) => void;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  /** Reset to the demo seed notifications, or replace with a specific list (e.g. []). */
  resetNotifications: (next?: AppNotification[]) => void;
}

export const NotificationContext = createContext<NotificationContextValue | null>(null);

export function useNotifications(): NotificationContextValue {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used inside <NotificationProvider>.');
  }
  return context;
}
