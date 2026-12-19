import {
  ArrowLeftRight,
  BarChart3,
  LayoutDashboard,
  LifeBuoy,
  PiggyBank,
  Settings,
  Sparkles,
  Target,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  description: string;
  icon: LucideIcon;
  keywords: string[];
}

export interface NavGroup {
  id: 'overview' | 'plan' | 'insights';
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    label: 'Overview',
    items: [
      {
        to: '/',
        label: 'Dashboard',
        description: 'Your balance, spending and savings at a glance',
        icon: LayoutDashboard,
        keywords: ['home', 'overview', 'summary', 'balance'],
      },
      {
        to: '/transactions',
        label: 'Transactions',
        description: 'Search, filter and add credits, debits and transfers',
        icon: ArrowLeftRight,
        keywords: ['ledger', 'payments', 'credits', 'debits', 'add transaction'],
      },
    ],
  },
  {
    id: 'plan',
    label: 'Plan & grow',
    items: [
      {
        to: '/budgets',
        label: 'Budgets',
        description: 'Monthly category limits and spending warnings',
        icon: Wallet,
        keywords: ['limits', 'zomato', 'canteen', 'shopping', 'travel', 'entertainment'],
      },
      {
        to: '/savings',
        label: 'Savings Centre',
        description: 'Dream, Big and Emergency savings in one place',
        icon: PiggyBank,
        keywords: ['savings', 'buckets', 'goals', 'contributions'],
      },
      {
        to: '/dream-board',
        label: 'Dream Board',
        description: 'A wishlist of things worth saving for',
        icon: Sparkles,
        keywords: ['wishlist', 'dreams', 'wish list', 'products'],
      },
      {
        to: '/big-savings',
        label: 'Big Savings',
        description: 'A dedicated target for your bigger plans',
        icon: Target,
        keywords: ['target', 'goal', 'big goal'],
      },
      {
        to: '/emergency-fund',
        label: 'Emergency Fund',
        description: 'A no-target cushion for real life',
        icon: LifeBuoy,
        keywords: ['emergency', 'cushion', 'withdrawals', 'safety net'],
      },
    ],
  },
  {
    id: 'insights',
    label: 'Insights',
    items: [
      {
        to: '/analytics',
        label: 'Analytics',
        description: 'Trends, category breakdowns and budget utilisation',
        icon: BarChart3,
        keywords: ['charts', 'reports', 'trends', 'spending', 'insights'],
      },
      {
        to: '/settings',
        label: 'Settings',
        description: 'Profile, appearance, privacy and data controls',
        icon: Settings,
        keywords: ['profile', 'privacy', 'security', 'preferences', 'currency', 'auth'],
      },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items);

export function findNavItem(pathname: string): NavItem | undefined {
  const exact = NAV_ITEMS.find((item) => item.to === pathname);
  if (exact) return exact;
  return [...NAV_ITEMS]
    .filter((item) => item.to !== '/')
    .sort((a, b) => b.to.length - a.to.length)
    .find((item) => pathname.startsWith(`${item.to}/`));
}
