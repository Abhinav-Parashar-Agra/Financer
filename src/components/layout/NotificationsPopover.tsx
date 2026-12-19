import { Bell, BellOff, CircleCheck, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useNotifications } from '@/context/notification-context';
import { cn } from '@/lib/utils';
import type { AppNotificationKind } from '@/types/notifications';
import { formatDateTime } from '@/utils/format';

const KIND_META: Record<
  AppNotificationKind,
  { icon: typeof Bell; tileClass: string }
> = {
  budget: {
    icon: TriangleAlert,
    tileClass: 'bg-[#FFF4D9] text-[#946200]',
  },
  goal: {
    icon: CircleCheck,
    tileClass: 'bg-[#E9F6EF] text-[#1B7451]',
  },
  system: {
    icon: ShieldCheck,
    tileClass: 'bg-[#FFF1E8] text-[#B54311]',
  },
};

export function NotificationsPopover() {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={
            unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'
          }
          className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#E7E1D8] bg-white text-[#58544F] shadow-[0_1px_2px_rgba(36,36,36,0.03)] transition-[border-color,color,background-color] hover:border-[#D6CCBE] hover:text-[#242424]"
        >
          <Bell className="h-[17px] w-[17px]" strokeWidth={1.9} aria-hidden="true" />
          {unreadCount > 0 ? (
            <span className="font-numeric absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#C94F16] px-1 text-[10px] leading-none font-bold text-white ring-2 ring-[#FAFAF8]">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          ) : null}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(384px,calc(100vw-2rem))] overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-[#F0EBE4] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-[17px] font-semibold tracking-[-0.02em]">
              Notifications
            </h2>
            {unreadCount > 0 ? (
              <span className="rounded-full bg-[#FFF1E8] px-2 py-0.5 text-[11px] font-bold text-[#963B0F]">
                {unreadCount} new
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={markAllAsRead}
            disabled={unreadCount === 0}
            className="text-xs font-semibold text-[#B54311] underline-offset-4 transition-colors hover:underline disabled:cursor-default disabled:text-[#A5A099] disabled:no-underline"
          >
            Mark all as read
          </button>
        </div>

        {notifications.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-10 text-center">
            <span className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F3EFE9] text-[#8C8881]">
              <BellOff className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
            </span>
            <p className="text-sm font-semibold">You&apos;re all caught up</p>
            <p className="mt-1 text-xs leading-relaxed text-[#77736D]">
              Budget alerts and savings milestones will appear here.
            </p>
          </div>
        ) : (
          <ul className="max-h-[380px] divide-y divide-[#F4F0EA] overflow-y-auto">
            {notifications.map((notification) => {
              const meta = KIND_META[notification.kind];
              const Icon = meta.icon;
              return (
                <li key={notification.id}>
                  <button
                    type="button"
                    onClick={() => {
                      markAsRead(notification.id);
                      setOpen(false);
                      if (notification.href) navigate(notification.href);
                    }}
                    className={cn(
                      'flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#FBF9F6]',
                      !notification.read && 'bg-[#FFFCF9]',
                    )}
                  >
                    <span
                      className={cn(
                        'mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                        meta.tileClass,
                      )}
                    >
                      <Icon className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start gap-2">
                        <span className="flex-1 text-[13px] leading-snug font-semibold text-[#2D2B28]">
                          {notification.title}
                        </span>
                        {!notification.read ? (
                          <span
                            className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#F47738]"
                            aria-label="Unread"
                          />
                        ) : null}
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-[#6B6B67]">
                        {notification.message}
                      </span>
                      <span className="mt-1.5 block text-[11px] font-medium text-[#928D86]">
                        {formatDateTime(notification.createdAt)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <div className="border-t border-[#F0EBE4] bg-[#FCFBF9] px-4 py-2.5 text-[11.5px] leading-relaxed text-[#77736D]">
          In-app only. Financer sends no emails, push notifications or trackers.
        </div>
      </PopoverContent>
    </Popover>
  );
}
