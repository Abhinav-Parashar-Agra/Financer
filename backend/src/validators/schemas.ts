/**
 * Zod request schemas. Every request body is validated with a strict object
 * so unexpected fields (including a client-supplied `userId`) are rejected.
 * Money fields accept decimal strings only and transform to BigInt paise.
 */
import { z } from 'zod';
import type { WishlistArtwork } from '../generated/prisma/client.js';
import { AppError, ErrorCodes } from '../errors/AppError.js';
import { isValidDateString, isValidPeriodKey, isValidTimeZone } from '../utils/dates.js';
import { parseMoneyString } from '../utils/money.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ValidationIssue {
  path: string;
  message: string;
  code: string;
}

/** Parse with a Zod schema or throw a safe 400 VALIDATION_ERROR AppError. */
export function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const issues: ValidationIssue[] = result.error.issues.map((issue) => ({
    path: issue.path.map(String).join('.'),
    message: issue.message,
    code: issue.code,
  }));
  const message =
    issues.length === 1 ? issues[0].message : 'Request validation failed. See error.details.issues.';
  throw new AppError(400, ErrorCodes.VALIDATION_ERROR, message, { issues });
}

function moneySchema(maxPaise: bigint, options: { allowZero?: boolean } = {}) {
  return z.string().transform((value, ctx) => {
    const parsed = parseMoneyString(value, { maxPaise, allowZero: options.allowZero });
    if (!parsed.ok) {
      ctx.addIssue({ code: 'custom', message: parsed.message });
      return z.NEVER;
    }
    return parsed.paise;
  });
}

function trimmedString(min: number, max: number, label = 'Value') {
  return z
    .string()
    .transform((value) => value.trim())
    .pipe(
      z
        .string()
        .min(min, `${label} must be at least ${min} character${min === 1 ? '' : 's'}.`)
        .max(max, `${label} must be at most ${max} characters.`),
    );
}

function intQueryParam(min: number, max: number, label: string) {
  return z
    .string()
    .regex(/^\d+$/, `${label} must be a positive whole number.`)
    .transform((value) => Number(value))
    .pipe(z.number().int().min(min, `${label} must be at least ${min}.`).max(max, `${label} must be at most ${max}.`));
}

function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      url.hostname.length > 0 &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

const dateSchema = z
  .string()
  .refine((value) => isValidDateString(value), 'Enter a valid calendar date in YYYY-MM-DD format.');
const periodKeySchema = z
  .string()
  .refine((value) => isValidPeriodKey(value), 'Period key must look like "2026-12".');
const uuidSchema = z.string().regex(UUID_PATTERN, 'Must be a valid UUID.');
const idParamsSchema = z.strictObject({ id: uuidSchema });

export const ARTWORK_VALUES = [
  'headphones',
  'keyboard',
  'camera',
  'earbuds',
  'lamp',
  'sneakers',
  'generic',
] as const;

const artworkSchema = z
  .enum(ARTWORK_VALUES)
  .transform((value) => value.toUpperCase() as WishlistArtwork);

const productUrlSchema = z
  .string()
  .max(2048, 'Product URL must be at most 2048 characters.')
  .refine((value) => isValidHttpUrl(value), 'Product link must start with http:// or https://.')
  .transform((value) => value.trim());

const periodQueryFields = {
  periodId: uuidSchema.optional(),
  periodKey: periodKeySchema.optional(),
};

function refineSinglePeriod(
  value: { periodId?: string; periodKey?: string },
  ctx: z.RefinementCtx,
): void {
  if (value.periodId && value.periodKey) {
    ctx.addIssue({
      code: 'custom',
      path: ['periodKey'],
      message: 'Specify either periodId or periodKey, not both.',
    });
  }
}

export function createSchemas(maxPaise: bigint) {
  const money = () => moneySchema(maxPaise);
  const nonNegativeMoney = () => moneySchema(maxPaise, { allowZero: true });

  const periodQuery = z
    .strictObject(periodQueryFields)
    .superRefine(refineSinglePeriod);

  return {
    idParams: idParamsSchema,

    emptyQuery: z.strictObject({}),

    // ── /me ────────────────────────────────────────────────────────────────
    meUpdateBody: z
      .strictObject({
        fullName: trimmedString(2, 120, 'Full name').optional(),
        email: z
          .string()
          .transform((value) => value.trim().toLowerCase())
          .pipe(
            z
              .string()
              .max(320, 'Email must be at most 320 characters.')
              .regex(EMAIL_PATTERN, 'Enter a valid email address.'),
          )
          .optional(),
        college: z
          .string()
          .max(160, 'College must be at most 160 characters.')
          .transform((value) => value.trim())
          .nullable()
          .optional(),
        course: z
          .string()
          .max(160, 'Course must be at most 160 characters.')
          .transform((value) => value.trim())
          .nullable()
          .optional(),
        timezone: z
          .string()
          .refine((value) => isValidTimeZone(value), 'Timezone must be a valid IANA name such as "Asia/Kolkata".')
          .optional(),
        preferences: z
          .strictObject({
            budgetAlerts: z.boolean().optional(),
            goalMilestones: z.boolean().optional(),
            reduceMotion: z.boolean().optional(),
          })
          .optional(),
      })
      .refine((value) => Object.keys(value).length > 0, {
        message: 'Provide at least one field to update.',
      }),

    // ── Dashboard / analytics ──────────────────────────────────────────────
    periodQuery,
    analyticsQuery: z
      .strictObject({
        ...periodQueryFields,
        months: intQueryParam(1, 24, 'months').optional(),
      })
      .superRefine(refineSinglePeriod),

    // ── Transactions ───────────────────────────────────────────────────────
    transactionCreateBody: z.strictObject({
      type: z.enum(['credit', 'debit'], {
        message: 'Transaction type must be "credit" or "debit". Use /savings/transfers for internal transfers.',
      }),
      amount: money(),
      category: trimmedString(1, 40, 'Category'),
      description: trimmedString(2, 200, 'Description'),
      counterparty: trimmedString(2, 100, 'Counterparty'),
      date: dateSchema,
    }),
    transactionPatchBody: z
      .strictObject({
        description: trimmedString(2, 200, 'Description').optional(),
        counterparty: trimmedString(2, 100, 'Counterparty').optional(),
        category: trimmedString(1, 40, 'Category').optional(),
      })
      .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
        message: 'Provide at least one field to update.',
      }),
    transactionReverseBody: z.strictObject({
      reason: trimmedString(3, 300, 'Reason'),
    }),
    transactionCorrectBody: z
      .strictObject({
        reason: trimmedString(3, 300, 'Reason'),
        amount: money().optional(),
        category: trimmedString(1, 40, 'Category').optional(),
        description: trimmedString(2, 200, 'Description').optional(),
        counterparty: trimmedString(2, 100, 'Counterparty').optional(),
        date: dateSchema.optional(),
      })
      .refine(
        (value) =>
          value.amount !== undefined ||
          value.category !== undefined ||
          value.description !== undefined ||
          value.counterparty !== undefined ||
          value.date !== undefined,
        { message: 'Provide at least one field to correct.' },
      ),
    transactionListQuery: z
      .strictObject({
        ...periodQueryFields,
        type: z.enum(['credit', 'debit', 'transfer']).optional(),
        category: trimmedString(1, 40, 'Category').optional(),
        status: z.enum(['posted', 'reversed', 'reversal', 'all']).optional(),
        search: trimmedString(1, 100, 'Search').optional(),
        dateFrom: dateSchema.optional(),
        dateTo: dateSchema.optional(),
        sort: z.enum(['date_desc', 'date_asc', 'amount_desc', 'amount_asc']).optional(),
        page: intQueryParam(1, 1_000_000, 'page').optional(),
        pageSize: intQueryParam(1, 100, 'pageSize').optional(),
      })
      .superRefine((value, ctx) => {
        refineSinglePeriod(value, ctx);
        if (value.dateFrom && value.dateTo && value.dateFrom > value.dateTo) {
          ctx.addIssue({
            code: 'custom',
            path: ['dateTo'],
            message: 'dateTo must be on or after dateFrom.',
          });
        }
      }),

    // ── Financial periods ──────────────────────────────────────────────────
    setupInitializeBody: z.strictObject({
      periodKey: periodKeySchema,
      openingBalance: nonNegativeMoney(),
      budgets: z
        .array(
          z.strictObject({
            category: trimmedString(1, 40, 'Category'),
            limit: money(),
          }),
        )
        .max(6)
        .optional(),
      savingsGoals: z
        .strictObject({
          bigTarget: money().optional(),
          emergencyFund: z.boolean().optional(),
        })
        .optional(),
      wishlist: z
        .array(
          z.strictObject({
            name: trimmedString(2, 52, 'Dream name'),
            price: money(),
            productUrl: productUrlSchema.nullable().optional(),
            artwork: artworkSchema.optional(),
          }),
        )
        .max(20)
        .optional(),
    }),

    periodCreateBody: z.strictObject({
      periodKey: periodKeySchema,
      openingBalance: nonNegativeMoney(),
    }),

    // ── Budgets ────────────────────────────────────────────────────────────
    budgetCreateBody: z.strictObject({
      periodId: uuidSchema,
      category: trimmedString(1, 40, 'Category'),
      limit: money(),
    }),
    budgetUpdateBody: z.strictObject({
      limit: money(),
    }),

    // ── Savings ────────────────────────────────────────────────────────────
    savingsGoalUpdateBody: z.strictObject({
      target: money(),
    }),
    savingsGoalCreateBody: z
      .strictObject({
        bucket: z.enum(['big', 'emergency']),
        target: money().optional(),
      })
      .superRefine((value, ctx) => {
        if (value.bucket === 'emergency' && value.target !== undefined) {
          ctx.addIssue({
            code: 'custom',
            path: ['target'],
            message: 'Emergency Fund has no target; omit target.',
          });
        }
      }),
    savingsGoalListQuery: z.strictObject({
      bucket: z.enum(['dream', 'big', 'emergency']).optional(),
    }),
    savingsTransferCreateBody: z
      .strictObject({
        direction: z.enum(['to-savings', 'from-savings']),
        bucket: z.enum(['dream', 'big', 'emergency']),
        goalId: uuidSchema.optional(),
        amount: money(),
        date: dateSchema.optional(),
        note: trimmedString(1, 240, 'Note').optional(),
      })
      .superRefine((value, ctx) => {
        if (value.bucket === 'dream' && !value.goalId) {
          ctx.addIssue({
            code: 'custom',
            path: ['goalId'],
            message: 'goalId is required when bucket is "dream".',
          });
        }
        if (value.bucket !== 'dream' && value.goalId !== undefined) {
          ctx.addIssue({
            code: 'custom',
            path: ['goalId'],
            message: 'goalId is only accepted when bucket is "dream".',
          });
        }
        if (value.direction === 'from-savings' && (!value.note || value.note.length < 3)) {
          ctx.addIssue({
            code: 'custom',
            path: ['note'],
            message: 'Add a short reason (at least 3 characters) for this withdrawal.',
          });
        }
      }),
    savingsTransferListQuery: z.strictObject({
      bucket: z.enum(['dream', 'big', 'emergency']).optional(),
      direction: z.enum(['to-savings', 'from-savings']).optional(),
      goalId: uuidSchema.optional(),
      periodId: uuidSchema.optional(),
      page: intQueryParam(1, 1_000_000, 'page').optional(),
      pageSize: intQueryParam(1, 100, 'pageSize').optional(),
    }),

    // ── Wishlist ───────────────────────────────────────────────────────────
    wishlistCreateBody: z.strictObject({
      name: trimmedString(2, 52, 'Dream name'),
      price: money(),
      productUrl: productUrlSchema.nullable().optional(),
      artwork: artworkSchema.optional(),
    }),
    wishlistUpdateBody: z
      .strictObject({
        name: trimmedString(2, 52, 'Dream name').optional(),
        price: money().optional(),
        productUrl: productUrlSchema.nullable().optional(),
        artwork: artworkSchema.optional(),
      })
      .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
        message: 'Provide at least one field to update.',
      }),
    wishlistDeleteBody: z.strictObject({
      date: dateSchema.optional(),
    }),
  };
}

export type ApiSchemas = ReturnType<typeof createSchemas>;

const schemaCache = new Map<bigint, ApiSchemas>();

/** Cache schemas per configured maximum amount (typically one config per process). */
export function getSchemas(maxPaise: bigint): ApiSchemas {
  let cached = schemaCache.get(maxPaise);
  if (!cached) {
    cached = createSchemas(maxPaise);
    schemaCache.set(maxPaise, cached);
  }
  return cached;
}
