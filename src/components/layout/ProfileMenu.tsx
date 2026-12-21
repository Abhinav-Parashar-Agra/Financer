import { ChevronDown, Database, Info, Settings, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useFinance } from '@/context/finance-context';
import { initialsOf } from '@/utils/format';

export function ProfileMenu() {
  const { state, mode } = useFinance();
  const navigate = useNavigate();
  const { user } = state;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Account menu for ${user.fullName} (${mode === 'demo' ? 'fictional demo profile' : 'local live account'})`}
          className="flex shrink-0 items-center gap-2.5 rounded-full p-0.5 text-left transition-colors hover:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C94F16]/35 lg:pr-2.5"
        >
          <span className="font-display inline-flex h-9 w-9 items-center justify-center rounded-full bg-[linear-gradient(140deg,#FFE7D8_0%,#FFD0B3_100%)] text-[12.5px] font-bold text-[#7A320D] ring-2 ring-white">
            {initialsOf(user.fullName)}
          </span>
          <span className="hidden min-w-0 flex-col lg:flex">
            <span className="max-w-[120px] truncate text-[12.5px] leading-tight font-semibold text-[#2D2B28]">
              {user.fullName}
            </span>
            <span className="text-[10.5px] leading-tight font-medium text-[#8C8881]">
              {mode === 'demo' ? 'Demo profile' : 'Local account'}
            </span>
          </span>
          <ChevronDown
            className="hidden h-3.5 w-3.5 text-[#8C8881] lg:block"
            strokeWidth={2}
            aria-hidden="true"
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[264px]">
        <DropdownMenuLabel className="flex items-center gap-3 px-2 py-2.5">
          <span className="font-display inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(140deg,#FFE7D8_0%,#FFD0B3_100%)] text-sm font-bold text-[#7A320D]">
            {initialsOf(user.fullName)}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-semibold text-[#242424]">
              {user.fullName}
            </span>
            <span className="block truncate text-[11.5px] font-normal text-[#77736D]">
              {user.email}
            </span>
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onSelect={() => navigate('/settings')}>
            <Settings aria-hidden="true" />
            Settings
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => navigate('/settings')}>
            <ShieldCheck aria-hidden="true" />
            Privacy &amp; data
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => navigate('/transactions')}>
            <Database aria-hidden="true" />
            Demo ledger
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <div className="flex items-start gap-2 px-2.5 py-2 text-[11.5px] leading-relaxed text-[#77736D]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B54311]" aria-hidden="true" />
          <span>
            {mode === 'demo'
              ? 'Fictional demo profile. No sign-in is connected and nothing is saved to an account.'
              : 'Local live account. Data is stored in local PostgreSQL; Google sign-in arrives in Day 4.'}
          </span>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
