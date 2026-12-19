import { CircleCheck, CircleX, Info, TriangleAlert, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

import { useNotifications } from '@/context/notification-context';
import { cn } from '@/lib/utils';
import type { ToastTone } from '@/types/notifications';

const TONE_META: Record<
  ToastTone,
  { icon: typeof Info; tileClass: string; barClass: string }
> = {
  success: {
    icon: CircleCheck,
    tileClass: 'bg-[#E9F6EF] text-[#1B7451]',
    barClass: 'bg-[#1B7A57]',
  },
  warning: {
    icon: TriangleAlert,
    tileClass: 'bg-[#FFF4D9] text-[#946200]',
    barClass: 'bg-[#D98A1C]',
  },
  info: {
    icon: Info,
    tileClass: 'bg-[#FFF1E8] text-[#B54311]',
    barClass: 'bg-[#F47738]',
  },
  error: {
    icon: CircleX,
    tileClass: 'bg-[#FDECEA] text-[#B42318]',
    barClass: 'bg-[#D14343]',
  },
};

export function ToastViewport() {
  const { toasts, dismissToast } = useNotifications();

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="pointer-events-none fixed right-4 bottom-4 z-[120] flex w-[calc(100vw-2rem)] max-w-[384px] flex-col gap-2.5 sm:right-6 sm:bottom-6"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const meta = TONE_META[toast.tone];
          const Icon = meta.icon;
          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.97 }}
              transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
              role="status"
              className="pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-[20px] border border-[#E8E2D9] bg-white p-3.5 pr-10 shadow-dialog"
            >
              <span
                className={cn('absolute inset-y-0 left-0 w-1', meta.barClass)}
                aria-hidden="true"
              />
              <span
                className={cn(
                  'ml-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                  meta.tileClass,
                )}
              >
                <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="text-[13px] leading-snug font-semibold text-[#2B2926]">
                  {toast.title}
                </p>
                {toast.message ? (
                  <p className="mt-1 text-xs leading-relaxed text-[#6B6B67]">{toast.message}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="absolute top-2.5 right-2.5 inline-flex h-7 w-7 items-center justify-center rounded-full text-[#8C8881] transition-colors hover:bg-[#F3EFE9] hover:text-[#242424]"
              >
                <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
