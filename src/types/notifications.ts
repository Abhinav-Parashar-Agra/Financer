export type ToastTone = 'success' | 'warning' | 'info' | 'error';

export interface ToastItem {
  id: string;
  tone: ToastTone;
  title: string;
  message?: string;
}

export type AppNotificationKind = 'budget' | 'goal' | 'system';

export interface AppNotification {
  id: string;
  kind: AppNotificationKind;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  /** Optional in-app route to open when the notification is selected. */
  href?: string;
}
