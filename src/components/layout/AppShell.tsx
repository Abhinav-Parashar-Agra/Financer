import { MotionConfig } from 'framer-motion';
import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';

import { SidebarContent } from '@/components/layout/Sidebar';
import { StaleDataBanner } from '@/components/layout/StaleDataBanner';
import { Topbar } from '@/components/layout/Topbar';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { ToastViewport } from '@/components/ui/toast-viewport';
import { useFinance } from '@/context/finance-context';
import { cn } from '@/lib/utils';

export function AppShell() {
  const { state, mode } = useFinance();
  const { reduceMotion } = state.preferences;
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.reduceMotion = String(reduceMotion);
    return () => {
      delete document.documentElement.dataset.reduceMotion;
    };
  }, [reduceMotion]);

  return (
    <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>
      <a
        href="#main-content"
        className="sr-only z-[200] rounded-full bg-[#242424] px-4 py-2 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to main content
      </a>

      <div className="app-canvas flex min-h-dvh">
        <aside
          aria-label="Sidebar"
          className={cn(
            'sticky top-0 z-20 hidden h-dvh shrink-0 flex-col border-r border-[#ECE8E1] bg-white transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] xl:flex',
            collapsed ? 'w-[88px]' : 'w-[268px]',
          )}
        >
          <SidebarContent
            collapsed={collapsed}
            onToggleCollapse={() => setCollapsed((previous) => !previous)}
          />
        </aside>

        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent title="Financer navigation" description="Move between Financer workspace pages.">
            <SidebarContent
              onNavigate={() => setMobileOpen(false)}
              onRequestClose={() => setMobileOpen(false)}
            />
          </SheetContent>
        </Sheet>

        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar onOpenMobileNav={() => setMobileOpen(true)} />
          <main
            id="main-content"
            tabIndex={-1}
            className="flex-1 px-4 pb-10 outline-none sm:px-6 xl:px-8 2xl:px-10"
          >
            <div className="mx-auto w-full max-w-[1480px] pt-6 lg:pt-8">
              <StaleDataBanner />
              <Outlet />
            </div>
          </main>
          <footer className="px-4 pb-6 sm:px-6 xl:px-8 2xl:px-10">
            <div className="mx-auto flex w-full max-w-[1480px] flex-col gap-1.5 border-t border-[#ECE8E1] pt-4 text-[11.5px] leading-relaxed text-[#8A857E] sm:flex-row sm:items-center sm:justify-between">
              {mode === 'demo' ? (
                <p>
                  Financer demo mode · Fictional demo data only · Live API is available from the
                  data-source switch
                </p>
              ) : (
                <p>
                  Financer live mode · Local Financer API + PostgreSQL · Confirmed after every
                  refresh
                </p>
              )}
              <p>Local-first · No analytics or trackers</p>
            </div>
          </footer>
        </div>

        <ToastViewport />
      </div>
    </MotionConfig>
  );
}
