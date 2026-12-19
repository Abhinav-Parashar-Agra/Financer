import {
  ArrowLeftRight,
  Clapperboard,
  Gift,
  Laptop,
  RotateCcw,
  Shapes,
  ShoppingBag,
  Soup,
  TrainFront,
  UtensilsCrossed,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

import type { TransactionCategory } from '@/types/finance';

const CATEGORY_ICONS: Record<TransactionCategory, LucideIcon> = {
  zomato: UtensilsCrossed,
  canteen: Soup,
  shopping: ShoppingBag,
  travel: TrainFront,
  entertainment: Clapperboard,
  miscellaneous: Shapes,
  allowance: Wallet,
  freelance: Laptop,
  refund: RotateCcw,
  gift: Gift,
  'internal-transfer': ArrowLeftRight,
};

export function CategoryIcon({
  category,
  className,
  strokeWidth = 1.8,
}: {
  category: TransactionCategory;
  className?: string;
  strokeWidth?: number;
}) {
  const Icon = CATEGORY_ICONS[category] ?? Shapes;
  return <Icon className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
}
