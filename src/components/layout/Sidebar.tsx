import { PanelLeftClose, PanelLeftOpen, ShieldCheck, X } from 'lucide-react';
import { NavLink } from 'react-router-dom';

import { BrandMark, BrandWordmark } from '@/components/layout/BrandMark';
import { useFinance } from '@/context/finance-context';
import { NAV_GROUPS } from '@/routes/navigation';
import { cn } from '@/lib/utils';

export interface SidebarContentProps {
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
  onRequestClose?: () => void;
}

export function SidebarContent({
  collapsed = false,
  onToggleCollapse,
  onNavigate,
  onRequestClose,
}: SidebarContentProps) {
  const { mode } = useFinance();
  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <div
        className={cn(
          'flex h-[76px] shrink-0 items-center gap-3',
          collapsed ? 'justify-center px-3' : 'px-5',
        )}
      >
        <NavLink
          to="/"
          onClick={onNavigate}
          aria-label="Financer — go to Dashboard"
          className="flex items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C94F16]/35 focus-visible:ring-offset-4"
        >
          <BrandMark />
          {collapsed ? null : <BrandWordmark />}
        </NavLink>
        {onRequestClose ? (
          <button
            type="button"
            onClick={onRequestClose}
            aria-label="Close navigation"
            className="ml-auto inline-flex h-9 w-9 items-center justify-center rounded-full text-[#6B6B67] transition-colors hover:bg-[#F3EFE9] hover:text-[#242424]"
          >
            <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {onToggleCollapse ? (
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-pressed={collapsed}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="absolute top-[88px] -right-3 z-10 hidden h-7 w-7 items-center justify-center rounded-full border border-[#E7E1D8] bg-white text-[#6B6B67] shadow-[0_4px_10px_rgba(36,36,36,0.08)] transition-[color,background-color,transform] duration-200 hover:scale-105 hover:bg-[#FFF7F1] hover:text-[#B54311] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C94F16]/35 xl:inline-flex"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          ) : (
            <PanelLeftClose className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          )}
        </button>
      ) : null}

      <nav
        aria-label="Main navigation"
        className={cn(
          'min-h-0 flex-1 overflow-y-auto pb-4',
          collapsed ? 'px-3.5' : 'px-3.5',
        )}
      >
        {NAV_GROUPS.map((group, groupIndex) => (
          <div key={group.id}>
            {collapsed ? (
              groupIndex > 0 ? (
                <div className="mx-auto my-4 h-px w-8 bg-[#EFEAE3]" aria-hidden="true" />
              ) : (
                <div className="h-3" aria-hidden="true" />
              )
            ) : (
              <p className="px-3 pt-4 pb-2 text-[11px] font-semibold text-[#8C8881]">
                {group.label}
              </p>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.to === '/'}
                      onClick={onNavigate}
                      title={collapsed ? item.label : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        cn(
                          'group relative flex h-11 items-center rounded-[14px] text-[13.5px] font-semibold transition-[background-color,color,box-shadow,transform] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C94F16]/40 focus-visible:ring-offset-2',
                          collapsed ? 'justify-center px-0' : 'gap-3 px-3',
                          isActive
                            ? 'bg-[linear-gradient(100deg,#C94F16_0%,#BD4513_100%)] text-white shadow-[0_12px_24px_-14px_rgba(185,65,19,0.85)]'
                            : 'text-[#58544F] hover:bg-[#F7F3EE] hover:text-[#242424]',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon
                            className={cn(
                              'h-[19px] w-[19px] shrink-0 transition-colors',
                              isActive
                                ? 'text-white'
                                : 'text-[#7D7871] group-hover:text-[#B54311]',
                            )}
                            strokeWidth={1.8}
                            aria-hidden="true"
                          />
                          <span className={cn('truncate', collapsed && 'sr-only')}>
                            {item.label}
                          </span>
                          {isActive && !collapsed ? (
                            <span
                              className="ml-auto h-1.5 w-1.5 rounded-full bg-white/80"
                              aria-hidden="true"
                            />
                          ) : null}
                        </>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className={cn('shrink-0', collapsed ? 'flex justify-center px-3 pb-5' : 'px-4 pb-4')}>
        {collapsed ? (
          <span
            title={
              mode === 'demo'
                ? 'Private by design — demo data stays in this tab'
                : 'Private by design — live data stays in local PostgreSQL'
            }
            className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[#F0E3D7] bg-[#FFF3EA] text-[#B54311]"
          >
            <ShieldCheck className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
            <span className="sr-only">
              {mode === 'demo'
                ? 'Private by design. Demo data stays in this tab.'
                : 'Private by design. Live data stays in local PostgreSQL.'}
            </span>
          </span>
        ) : (
          <div className="relative overflow-hidden rounded-[20px] border border-[#F0E3D7] bg-[linear-gradient(155deg,#FFF9F4_0%,#FFF0E5_100%)] p-4">
            <div
              className="absolute -top-8 -right-8 h-24 w-24 rounded-full bg-[#FF9B62]/20 blur-xl"
              aria-hidden="true"
            />
            <div className="relative flex items-start gap-3">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-white text-[#B54311] shadow-[0_6px_14px_-8px_rgba(180,83,28,0.45)]">
                <ShieldCheck className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-bold text-[#3A2317]">Private by design</p>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#7A5E4D]">
                  {mode === 'demo'
                    ? 'Demo mode. Sample data lives in this tab only and resets on refresh.'
                    : 'Live mode. Data stays in your local PostgreSQL database on this machine.'}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
