import { ErrorCodes, notFound } from '../errors/AppError.js';
import { listAccountsByUser } from '../repositories/accountRepository.js';
import { findLatestPeriod, findPeriodByKey } from '../repositories/periodRepository.js';
import { periodKeyForDate } from '../utils/dates.js';
import type { ServiceContext } from './context.js';
import { toAccountDto } from './dto.js';
import { getPeriodBankState, getUserToday } from './ledger.js';

const ACCOUNT_TYPE_ORDER: Record<string, number> = {
  BANK: 0,
  SAVINGS_BIG: 1,
  SAVINGS_EMERGENCY: 2,
  SAVINGS_DREAM: 3,
};

export async function listAccounts(ctx: ServiceContext, userId: string) {
  const { today } = await getUserToday(ctx, ctx.prisma, userId);
  const currentPeriodKey = periodKeyForDate(today);

  const [accounts, goals, contributionGroups, bankPeriodCurrent] = await Promise.all([
    listAccountsByUser(ctx.prisma, userId),
    ctx.prisma.savingsGoal.findMany({
      where: { userId },
      include: { wishlistItem: { select: { id: true } } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    }),
    ctx.prisma.savingsContribution.groupBy({
      by: ['accountId', 'kind'],
      where: { userId },
      _sum: { amountPaise: true },
    }),
    findPeriodByKey(ctx.prisma, userId, currentPeriodKey),
  ]);

  const bankPeriod = bankPeriodCurrent ?? (await findLatestPeriod(ctx.prisma, userId));
  let bankBalancePaise = 0n;
  let asOf: { periodId: string; periodKey: string } | null = null;
  if (bankPeriod) {
    const state = await getPeriodBankState(ctx.prisma, bankPeriod);
    bankBalancePaise = state.balancePaise;
    asOf = { periodId: bankPeriod.id, periodKey: bankPeriod.periodKey };
  }

  const savingsBalances = new Map<string, bigint>();
  for (const group of contributionGroups) {
    const sum = group._sum.amountPaise ?? 0n;
    const current = savingsBalances.get(group.accountId) ?? 0n;
    savingsBalances.set(group.accountId, group.kind === 'CONTRIBUTION' ? current + sum : current - sum);
  }
  const goalByAccount = new Map(goals.map((goal) => [goal.accountId, goal]));

  const sorted = [...accounts].sort((a, b) => {
    const byType = (ACCOUNT_TYPE_ORDER[a.type] ?? 99) - (ACCOUNT_TYPE_ORDER[b.type] ?? 99);
    if (byType !== 0) return byType;
    const byCreated = a.createdAt.getTime() - b.createdAt.getTime();
    if (byCreated !== 0) return byCreated;
    return a.id.localeCompare(b.id);
  });

  return {
    items: sorted.map((account) => {
      const goal = goalByAccount.get(account.id);
      const isBank = account.type === 'BANK';
      return {
        ...toAccountDto(
          account,
          isBank ? bankBalancePaise : (savingsBalances.get(account.id) ?? 0n),
          isBank ? asOf : null,
        ),
        savings: goal
          ? {
              goalId: goal.id,
              bucket: goal.bucket.toLowerCase(),
              goalStatus: goal.status.toLowerCase(),
              wishlistItemId: goal.wishlistItem?.id ?? null,
            }
          : null,
      };
    }),
  };
}

export async function getAccount(ctx: ServiceContext, userId: string, accountId: string) {
  const { items } = await listAccounts(ctx, userId);
  const found = items.find((account) => account.id === accountId);
  if (!found) throw notFound(ErrorCodes.ACCOUNT_NOT_FOUND, 'Account not found.');
  return found;
}
