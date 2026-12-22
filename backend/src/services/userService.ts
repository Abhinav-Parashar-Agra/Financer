import { ErrorCodes, AppError, conflict, validationError } from '../errors/AppError.js';
import { createSystemCategories } from '../repositories/categoryRepository.js';
import { createAccount } from '../repositories/accountRepository.js';
import { createAuditEvent } from '../repositories/auditRepository.js';
import {
  createUser,
  findLocalOwner,
  findOldestUser,
  findUserByEmail,
  findUserById,
  updateUser,
} from '../repositories/userRepository.js';
import { isValidTimeZone } from '../utils/dates.js';
import type { ServiceContext } from './context.js';
import { toUserDto } from './dto.js';

export interface BootstrapUserInput {
  email: string;
  fullName: string;
  isLocalOwner?: boolean;
  /** Defaults to true for tests/demo seed; the clean local owner starts with bank + categories only. */
  includeSavingsGoals?: boolean;
  college?: string | null;
  course?: string | null;
  timezone?: string;
  currency?: string;
  bankAccountName?: string;
  institutionLabel?: string | null;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Create a user with all required owner-scoped defaults:
 * system categories, one bank account, one Big Savings goal/account and one
 * Emergency Fund goal/account. Dream goals/accounts are created with wishlist
 * items. Used by the seed script and by local-owner bootstrap.
 */
export async function bootstrapUser(ctx: ServiceContext, input: BootstrapUserInput) {
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  if (!EMAIL_PATTERN.test(email) || email.length > 320) {
    throw validationError('A valid email address is required.');
  }
  if (fullName.length < 2 || fullName.length > 120) {
    throw validationError('Full name must be between 2 and 120 characters.');
  }
  const timezone = input.timezone ?? 'Asia/Kolkata';
  if (!isValidTimeZone(timezone)) {
    throw validationError('Timezone must be a valid IANA timezone name such as "Asia/Kolkata".');
  }
  const currency = input.currency ?? 'INR';
  if (currency !== 'INR') {
    throw validationError('Only INR is supported in this milestone.');
  }

  return ctx.prisma.$transaction(async (tx) => {
    const user = await createUser(tx, {
      email,
      fullName,
      isLocalOwner: input.isLocalOwner ?? false,
      college: input.college ?? null,
      course: input.course ?? null,
      timezone,
      currency,
    });

    await createSystemCategories(tx, user.id);

    await createAccount(tx, {
      userId: user.id,
      name: input.bankAccountName?.trim() || 'Primary Bank Account',
      type: 'BANK',
      currency,
      institutionLabel: input.institutionLabel ?? null,
    });

    if (input.includeSavingsGoals !== false) {
      const bigAccount = await createAccount(tx, {
        userId: user.id,
        name: 'Big Savings',
        type: 'SAVINGS_BIG',
        currency,
      });
      const emergencyAccount = await createAccount(tx, {
        userId: user.id,
        name: 'Emergency Fund',
        type: 'SAVINGS_EMERGENCY',
        currency,
      });

      await tx.savingsGoal.createMany({
        data: [
          {
            userId: user.id,
            accountId: bigAccount.id,
            bucket: 'BIG',
            title: 'Big Savings',
            targetAmountPaise: null,
            status: 'ACTIVE',
          },
          {
            userId: user.id,
            accountId: emergencyAccount.id,
            bucket: 'EMERGENCY',
            title: 'Emergency Fund',
            targetAmountPaise: null,
            status: 'ACTIVE',
          },
        ],
      });
    }

    return user;
  });
}

/**
 * Ensure the single local owner exists.
 *
 * - Existing owner marker wins (preserves the current owner row and all of its
 *   financial records).
 * - An existing user matching LOCAL_OWNER_EMAIL is promoted.
 * - A lone legacy user is promoted so existing data stays reachable.
 * - An empty database bootstraps one owner with default categories/accounts.
 *
 * Never accepts an owner id or email from a request.
 */
export async function ensureLocalOwner(ctx: ServiceContext) {
  const owner = await findLocalOwner(ctx.prisma);
  if (owner) return owner;

  const byEmail = await findUserByEmail(ctx.prisma, ctx.config.localOwnerEmail);
  if (byEmail) {
    return updateUser(ctx.prisma, byEmail.id, { isLocalOwner: true });
  }

  const userCount = await ctx.prisma.user.count();
  if (userCount === 1) {
    const onlyUser = await findOldestUser(ctx.prisma);
    if (onlyUser) {
      return updateUser(ctx.prisma, onlyUser.id, { isLocalOwner: true });
    }
  }
  if (userCount > 1) {
    throw new Error(
      'Multiple user rows exist but none is marked as the local owner. Set LOCAL_OWNER_EMAIL to the owner account and restart.',
    );
  }

  return bootstrapUser(ctx, {
    email: ctx.config.localOwnerEmail,
    fullName: ctx.config.localOwnerFullName,
    isLocalOwner: true,
    includeSavingsGoals: false,
  });
}

export async function getProfile(ctx: ServiceContext, userId: string) {
  const user = await findUserById(ctx.prisma, userId);
  if (!user) throw new AppError(401, ErrorCodes.USER_NOT_FOUND, 'Authenticated user no longer exists.');
  return toUserDto(user);
}

export interface UpdateProfileInput {
  fullName?: string;
  email?: string;
  college?: string | null;
  course?: string | null;
  timezone?: string;
  preferences?: {
    budgetAlerts?: boolean;
    goalMilestones?: boolean;
    reduceMotion?: boolean;
  };
}

export async function updateProfile(
  ctx: ServiceContext,
  userId: string,
  input: UpdateProfileInput,
  requestId: string,
) {
  const existing = await findUserById(ctx.prisma, userId);
  if (!existing) throw new AppError(401, ErrorCodes.USER_NOT_FOUND, 'Authenticated user no longer exists.');

  const changedFields: string[] = [];
  const data: Record<string, unknown> = {};

  if (input.fullName !== undefined) {
    const fullName = input.fullName.trim();
    if (fullName.length < 2 || fullName.length > 120) {
      throw validationError('Full name must be between 2 and 120 characters.');
    }
    data.fullName = fullName;
    changedFields.push('fullName');
  }
  if (input.email !== undefined) {
    const email = input.email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(email) || email.length > 320) {
      throw validationError('Enter a valid email address.');
    }
    if (email !== existing.email) {
      const owner = await findUserByEmail(ctx.prisma, email);
      if (owner && owner.id !== userId) {
        throw conflict(ErrorCodes.CONFLICT, 'That email address is already in use.');
      }
    }
    data.email = email;
    changedFields.push('email');
  }
  if (input.college !== undefined) {
    data.college = input.college === null ? null : input.college.trim() || null;
    changedFields.push('college');
  }
  if (input.course !== undefined) {
    data.course = input.course === null ? null : input.course.trim() || null;
    changedFields.push('course');
  }
  if (input.timezone !== undefined) {
    if (!isValidTimeZone(input.timezone)) {
      throw validationError('Timezone must be a valid IANA timezone name such as "Asia/Kolkata".');
    }
    data.timezone = input.timezone;
    changedFields.push('timezone');
  }
  if (input.preferences) {
    if (input.preferences.budgetAlerts !== undefined) {
      data.budgetAlerts = input.preferences.budgetAlerts;
      changedFields.push('preferences.budgetAlerts');
    }
    if (input.preferences.goalMilestones !== undefined) {
      data.goalMilestones = input.preferences.goalMilestones;
      changedFields.push('preferences.goalMilestones');
    }
    if (input.preferences.reduceMotion !== undefined) {
      data.reduceMotion = input.preferences.reduceMotion;
      changedFields.push('preferences.reduceMotion');
    }
  }

  if (changedFields.length === 0) {
    throw validationError('Provide at least one profile or preference field to update.');
  }

  const updated = await ctx.prisma.$transaction(async (tx) => {
    const user = await updateUser(tx, userId, data);
    await createAuditEvent(tx, {
      userId,
      action: 'USER_PROFILE_UPDATED',
      entityType: 'USER',
      entityId: userId,
      metadata: { changedFields },
      requestId,
    });
    return user;
  });

  return toUserDto(updated);
}
