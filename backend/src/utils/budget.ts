/**
 * Budget evaluation — exact integer arithmetic.
 *
 * Thresholds (Day 2 contract):
 *   < 70%        none
 *   70% – <90%   informational
 *   90% – <100%  warning
 *   = 100%       exhausted
 *   > 100%       overspending
 *
 * All threshold comparisons use cross-multiplication on BigInt so values on a
 * boundary (for example exactly 90% of a non-round limit) are never misjudged
 * because of floating point rounding.
 */
import { formatPaise } from './money.js';

export type BudgetStatus = 'normal' | 'approaching' | 'exhausted' | 'overspent';

export type BudgetWarningLevel = 'none' | 'informational' | 'warning' | 'exhausted' | 'overspending';

export interface BudgetWarning {
  level: BudgetWarningLevel;
  title: string;
  message: string;
}

export interface BudgetState {
  spentPaise: bigint;
  remainingPaise: bigint;
  overspentByPaise: bigint;
  /** Integer basis points (1% = 100 bp), truncated. */
  basisPoints: bigint;
  /** Display-only percentage (for example 70 for 70%). Computed from integer bp. */
  percentageUsed: number;
  /** Display-only ratio (for example 0.7 for 70%). */
  ratio: number;
  status: BudgetStatus;
  warningLevel: BudgetWarningLevel;
  warning: BudgetWarning | null;
}

const SAFE_BASIS_POINTS_CAP = 9_000_000_000_000_000n;

function formatPercentDisplay(basisPoints: bigint): string {
  const whole = basisPoints / 100n;
  const fraction = basisPoints % 100n;
  if (fraction === 0n) return whole.toString();
  return `${whole.toString()}.${fraction.toString().padStart(2, '0').replace(/0+$/, '')}`;
}

export function evaluateBudget(
  limitPaise: bigint,
  spentPaise: bigint,
  categoryLabel: string,
): BudgetState {
  if (limitPaise <= 0n) throw new RangeError('Budget limit must be greater than zero.');
  if (spentPaise < 0n) throw new RangeError('Budget spending cannot be negative.');

  const remainingPaise = limitPaise - spentPaise;
  const overspentByPaise = spentPaise > limitPaise ? spentPaise - limitPaise : 0n;
  const basisPoints = (spentPaise * 10000n) / limitPaise;
  const cappedBasisPoints = basisPoints > SAFE_BASIS_POINTS_CAP ? SAFE_BASIS_POINTS_CAP : basisPoints;
  const percentageUsed = Number(cappedBasisPoints) / 100;
  const ratio = Number(cappedBasisPoints) / 10000;

  const spentTimes100 = spentPaise * 100n;
  let warningLevel: BudgetWarningLevel;
  if (spentPaise > limitPaise) warningLevel = 'overspending';
  else if (spentPaise === limitPaise) warningLevel = 'exhausted';
  else if (spentTimes100 >= limitPaise * 90n) warningLevel = 'warning';
  else if (spentTimes100 >= limitPaise * 70n) warningLevel = 'informational';
  else warningLevel = 'none';

  let status: BudgetStatus;
  if (spentPaise > limitPaise) status = 'overspent';
  else if (spentPaise === limitPaise) status = 'exhausted';
  else if (spentTimes100 >= limitPaise * 70n) status = 'approaching';
  else status = 'normal';

  let warning: BudgetWarning | null = null;
  const percentText = formatPercentDisplay(cappedBasisPoints);
  switch (warningLevel) {
    case 'informational':
      warning = {
        level: warningLevel,
        title: `${categoryLabel} is nearing its limit`,
        message: `You have used ${percentText}% of your ${categoryLabel} budget. ${formatPaise(remainingPaise)} remains for this period.`,
      };
      break;
    case 'warning':
      warning = {
        level: warningLevel,
        title: `${categoryLabel} budget is close to its limit`,
        message: `You have used ${percentText}% of your ${categoryLabel} budget. Only ${formatPaise(remainingPaise)} remains for this period.`,
      };
      break;
    case 'exhausted':
      warning = {
        level: warningLevel,
        title: `${categoryLabel} budget is fully used`,
        message: `You have reached the ${formatPaise(limitPaise)} limit. New spending is still recorded, but it will be flagged as over budget.`,
      };
      break;
    case 'overspending':
      warning = {
        level: warningLevel,
        title: `${categoryLabel} is over budget`,
        message: `You are ${formatPaise(overspentByPaise)} over the ${formatPaise(limitPaise)} limit. The transaction was still accepted.`,
      };
      break;
    case 'none':
      warning = null;
      break;
  }

  return {
    spentPaise,
    remainingPaise,
    overspentByPaise,
    basisPoints,
    percentageUsed,
    ratio,
    status,
    warningLevel,
    warning,
  };
}

/** Compute a non-negative display fraction (share) as integer basis points. */
export function shareBasisPoints(part: bigint, total: bigint): bigint {
  if (total <= 0n || part <= 0n) return 0n;
  if (part >= total) return 10000n;
  return (part * 10000n) / total;
}

/** Convert basis points to a display-only number (for example 2500n → 0.25). */
export function basisPointsToRatio(basisPoints: bigint): number {
  const capped =
    basisPoints > SAFE_BASIS_POINTS_CAP
      ? SAFE_BASIS_POINTS_CAP
      : basisPoints < -SAFE_BASIS_POINTS_CAP
        ? -SAFE_BASIS_POINTS_CAP
        : basisPoints;
  return Number(capped) / 10000;
}
