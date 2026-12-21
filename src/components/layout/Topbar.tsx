import { ChevronRight, Menu } from 'lucide-react';
import { useLocation } from 'react-router-dom';

import { DataSourceControl } from '@/components/layout/DataSourceControl';
import { NotificationsPopover } from '@/components/layout/NotificationsPopover';
import { PeriodSelector } from '@/components/layout/PeriodSelector';
import { ProfileMenu } from '@/components/layout/ProfileMenu';
import { SearchCommand } from '@/components/layout/SearchCommand';
import { findNavItem } from '@/routes/navigation';

export function Topbar({ onOpenMobileNav }: { onOpenMobileNav: () => void }) {
  const { pathname } = useLocation();
  const current = findNavItem(pathname);

  return (
    <header className="sticky top-0 z-30 border-b border-[#ECE8E1]/80 bg-[#FAFAF8]/88 backdrop-blur-xl">
      <div className="flex h-[72px] items-center gap-2.5 px-4 sm:gap-3 sm:px-6 xl:px-8 2xl:px-10">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#E7E1D8] bg-white text-[#4E4B46] transition-colors hover:border-[#D6CCBE] hover:text-[#242424] xl:hidden"
        >
          <Menu className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden="true" />
        </button>

        <div className="min-w-0 flex-1">
          <nav aria-label="Breadcrumb" className="hidden items-center gap-1.5 text-xs sm:flex">
            <span className="text-[#8C8881]">Financer</span>
            <ChevronRight className="h-3.5 w-3.5 text-[#B5AFA7]" strokeWidth={1.8} aria-hidden="true" />
            <span className="truncate font-semibold text-[#4B4843]">
              {current?.label ?? 'Page not found'}
            </span>
          </nav>
          <p className="truncate font-display text-[17px] leading-none font-semibold tracking-[-0.025em] text-[#242424] sm:hidden">
            {current?.label ?? 'Page not found'}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <DataSourceControl />
          <SearchCommand />
          <PeriodSelector />
          <NotificationsPopover />
          <ProfileMenu />
        </div>
      </div>
    </header>
  );
}
