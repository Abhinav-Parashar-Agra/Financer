import { describe, expect, it } from 'vitest';
import { evaluateBudget, shareBasisPoints, basisPointsToRatio } from '../../src/utils/budget.js';

const LIMIT_100 = 10_000n; // ₹100.00

describe('budget thresholds (70 / 90 / 100 / >100)', () => {
  const cases: Array<[string, bigint, string, string]> = [
    ['0.00', 0n, 'normal', 'none'],
    ['69.00', 6_900n, 'normal', 'none'],
    ['70.00', 7_000n, 'approaching', 'informational'],
    ['89.00', 8_900n, 'approaching', 'informational'],
    ['90.00', 9_000n, 'approaching', 'warning'],
    ['99.00', 9_900n, 'approaching', 'warning'],
    ['100.00', 10_000n, 'exhausted', 'exhausted'],
    ['101.00', 10_100n, 'overspent', 'overspending'],
  ];

  for (const [spentLabel, spentPaise, status, warningLevel] of cases) {
    it(`spent ₹${spentLabel} of ₹100 → ${status} / ${warningLevel}`, () => {
      const state = evaluateBudget(LIMIT_100, spentPaise, 'Zomato');
      expect(state.status).toBe(status);
      expect(state.warningLevel).toBe(warningLevel);
      expect(state.remainingPaise).toBe(10_000n - spentPaise);
      expect(state.overspentByPaise).toBe(spentPaise > 10_000n ? spentPaise - 10_000n : 0n);
      expect(state.warning === null).toBe(warningLevel === 'none');
      if (state.warning) expect(state.warning.level).toBe(warningLevel);
    });
  }

  it('uses exact integer cross-multiplication for non-round limits', () => {
    // Zomato ₹600 budget: 70% = ₹420.00, 90% = ₹540.00.
    const limit = 60_000n;
    expect(evaluateBudget(limit, 41_999n, 'Zomato').warningLevel).toBe('none'); // 69.998%
    expect(evaluateBudget(limit, 42_000n, 'Zomato').warningLevel).toBe('informational'); // 70.000%
    expect(evaluateBudget(limit, 53_999n, 'Zomato').warningLevel).toBe('informational'); // 89.998%
    expect(evaluateBudget(limit, 54_000n, 'Zomato').warningLevel).toBe('warning'); // 90.000%
    expect(evaluateBudget(limit, 59_999n, 'Zomato').warningLevel).toBe('warning'); // 99.998%
    expect(evaluateBudget(limit, 60_000n, 'Zomato').warningLevel).toBe('exhausted');
    expect(evaluateBudget(limit, 60_001n, 'Zomato').warningLevel).toBe('overspending');
  });

  it('computes percentage, ratio and overspend values from integer basis points', () => {
    const normal = evaluateBudget(60_000n, 42_000n, 'Zomato'); // 70%
    expect(normal.basisPoints).toBe(7_000n);
    expect(normal.percentageUsed).toBe(70);
    expect(normal.ratio).toBe(0.7);
    expect(normal.remainingPaise).toBe(18_000n);
    expect(normal.overspentByPaise).toBe(0n);

    const third = evaluateBudget(60_000n, 20_000n, 'Zomato'); // 33.333…%
    expect(third.basisPoints).toBe(3_333n);
    expect(third.percentageUsed).toBe(33.33);
    expect(third.ratio).toBe(0.3333);

    const over = evaluateBudget(60_000n, 69_600n, 'Zomato'); // 116%
    expect(over.percentageUsed).toBe(116);
    expect(over.remainingPaise).toBe(-9_600n);
    expect(over.overspentByPaise).toBe(9_600n);
    expect(over.warning?.message).toContain('96.00');
  });

  it('never rejects spending — only reports state', () => {
    const state = evaluateBudget(LIMIT_100, 1_000_000n, 'Canteen');
    expect(state.status).toBe('overspent');
    expect(state.warningLevel).toBe('overspending');
    expect(state.overspentByPaise).toBe(990_000n);
  });

  it('rejects invalid inputs rather than producing nonsense', () => {
    expect(() => evaluateBudget(0n, 0n, 'Zomato')).toThrow(RangeError);
    expect(() => evaluateBudget(-100n, 0n, 'Zomato')).toThrow(RangeError);
    expect(() => evaluateBudget(LIMIT_100, -1n, 'Zomato')).toThrow(RangeError);
  });

  it('computes shares and ratios for analytics', () => {
    expect(shareBasisPoints(2_500n, 10_000n)).toBe(2_500n);
    expect(basisPointsToRatio(2_500n)).toBe(0.25);
    expect(shareBasisPoints(0n, 0n)).toBe(0n);
    expect(shareBasisPoints(5_000n, 10_000n)).toBe(5_000n);
  });
});
