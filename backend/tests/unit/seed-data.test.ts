import { describe, expect, it } from 'vitest';
import {
  DEMO_CONTRIBUTIONS,
  DEMO_LEDGER,
  DEMO_OPENING_BANK_RUPEES,
  DEMO_PERIOD_KEYS,
  DEMO_WISHLIST,
} from '../../prisma/seed-data.js';
import { periodKeyForDate } from '../../src/utils/dates.js';

/**
 * Verifies the fictional seed data itself reconciles to the Day 1 table before
 * any database is involved. (The seed script re-verifies through PostgreSQL.)
 */
describe('fictional seed data reconciliation (Day 1 parity, in rupees)', () => {
  const creditsByPeriod: Record<string, number> = {};
  const debitsByPeriod: Record<string, number> = {};
  for (const entry of DEMO_LEDGER) {
    const key = periodKeyForDate(entry.date);
    if (entry.type === 'credit') creditsByPeriod[key] = (creditsByPeriod[key] ?? 0) + entry.amountRupees;
    else debitsByPeriod[key] = (debitsByPeriod[key] ?? 0) + entry.amountRupees;
  }

  const netSavingsByPeriod: Record<string, number> = {};
  const bucketTotals: Record<string, number> = { dream: 0, big: 0, emergency: 0 };
  const dreamSaved: Record<string, number> = {};
  for (const seed of DEMO_CONTRIBUTIONS) {
    const key = periodKeyForDate(seed.date);
    const signed = seed.kind === 'withdrawal' ? -seed.amountRupees : seed.amountRupees;
    netSavingsByPeriod[key] = (netSavingsByPeriod[key] ?? 0) + signed;
    bucketTotals[seed.bucket] += signed;
    if (seed.dreamKey) dreamSaved[seed.dreamKey] = (dreamSaved[seed.dreamKey] ?? 0) + signed;
  }

  it('matches the Sep–Dec credits, debits and net savings table', () => {
    expect(creditsByPeriod).toMatchObject({
      '2026-09': 25_000,
      '2026-10': 29_800,
      '2026-11': 32_450,
      '2026-12': 33_920,
    });
    expect(debitsByPeriod).toMatchObject({
      '2026-09': 10_450,
      '2026-10': 12_600,
      '2026-11': 14_300,
      '2026-12': 12_110,
    });
    expect(netSavingsByPeriod).toMatchObject({
      '2026-07': 6_500,
      '2026-08': 6_200,
      '2026-09': 7_400,
      '2026-10': 6_900,
      '2026-11': 11_200,
      '2026-12': 9_000,
    });
  });

  it('reconciles closing and opening bank balances across all periods', () => {
    let opening = DEMO_OPENING_BANK_RUPEES['2026-07'];
    const closings: Record<string, number> = {};
    for (const key of DEMO_PERIOD_KEYS) {
      expect(DEMO_OPENING_BANK_RUPEES[key]).toBe(opening);
      const closing =
        opening +
        (creditsByPeriod[key] ?? 0) -
        (debitsByPeriod[key] ?? 0) -
        (netSavingsByPeriod[key] ?? 0);
      closings[key] = closing;
      opening = closing;
    }
    expect(closings).toEqual({
      '2026-07': 18_700,
      '2026-08': 12_500,
      '2026-09': 19_650,
      '2026-10': 29_950,
      '2026-11': 36_900,
      '2026-12': 49_710,
    });
  });

  it('matches the savings buckets and per-dream saved amounts', () => {
    expect(bucketTotals).toEqual({ dream: 12_400, big: 16_500, emergency: 18_300 });
    expect(bucketTotals.dream + bucketTotals.big + bucketTotals.emergency).toBe(47_200);
    expect(dreamSaved).toMatchObject({
      'dream-sony-xm5': 6_800,
      'dream-keychron-k2': 3_200,
      'dream-instax-mini': 1_600,
      'dream-earbuds': 800,
    });
    for (const dream of DEMO_WISHLIST) {
      expect(dreamSaved[dream.key]).toBeLessThan(dream.priceRupees);
    }
  });
});
