-- CreateEnum
CREATE TYPE "AccountType" AS ENUM ('BANK', 'SAVINGS_DREAM', 'SAVINGS_BIG', 'SAVINGS_EMERGENCY');

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "PeriodStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "CategoryKind" AS ENUM ('EXPENSE', 'INCOME', 'TRANSFER');

-- CreateEnum
CREATE TYPE "TransactionType" AS ENUM ('CREDIT', 'DEBIT', 'TRANSFER');

-- CreateEnum
CREATE TYPE "TransactionStatus" AS ENUM ('POSTED', 'REVERSED', 'REVERSAL');

-- CreateEnum
CREATE TYPE "TransferDirection" AS ENUM ('TO_SAVINGS', 'FROM_SAVINGS');

-- CreateEnum
CREATE TYPE "SavingsBucket" AS ENUM ('DREAM', 'BIG', 'EMERGENCY');

-- CreateEnum
CREATE TYPE "SavingsGoalStatus" AS ENUM ('ACTIVE', 'ACHIEVED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ContributionKind" AS ENUM ('CONTRIBUTION', 'WITHDRAWAL');

-- CreateEnum
CREATE TYPE "WishlistPurchaseStatus" AS ENUM ('SAVING', 'READY', 'PURCHASED');

-- CreateEnum
CREATE TYPE "WishlistArtwork" AS ENUM ('HEADPHONES', 'KEYBOARD', 'CAMERA', 'EARBUDS', 'LAMP', 'SNEAKERS', 'GENERIC');

-- CreateEnum
CREATE TYPE "IdempotencyStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "google_subject" TEXT,
    "email" VARCHAR(320) NOT NULL,
    "full_name" VARCHAR(120) NOT NULL,
    "college" VARCHAR(160),
    "course" VARCHAR(160),
    "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
    "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
    "budget_alerts" BOOLEAN NOT NULL DEFAULT true,
    "goal_milestones" BOOLEAN NOT NULL DEFAULT true,
    "reduce_motion" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "financial_accounts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "type" "AccountType" NOT NULL,
    "status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
    "institution_label" VARCHAR(160),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "financial_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "financial_periods" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "period_key" VARCHAR(7) NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "opening_bank_balance_paise" BIGINT NOT NULL,
    "status" "PeriodStatus" NOT NULL DEFAULT 'OPEN',
    "closed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "financial_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transaction_categories" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "slug" VARCHAR(40) NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "kind" "CategoryKind" NOT NULL,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transaction_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transactions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "period_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "type" "TransactionType" NOT NULL,
    "status" "TransactionStatus" NOT NULL DEFAULT 'POSTED',
    "amount_paise" BIGINT NOT NULL,
    "description" VARCHAR(240) NOT NULL,
    "counterparty" VARCHAR(120) NOT NULL,
    "transaction_date" DATE NOT NULL,
    "transfer_direction" "TransferDirection",
    "reversal_of_id" UUID,
    "corrects_transaction_id" UUID,
    "idempotency_key" VARCHAR(128),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budgets" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "period_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "limit_paise" BIGINT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "budgets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "savings_goals" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "bucket" "SavingsBucket" NOT NULL,
    "title" VARCHAR(80) NOT NULL,
    "target_amount_paise" BIGINT,
    "status" "SavingsGoalStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "savings_goals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wishlist_items" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "goal_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "price_paise" BIGINT NOT NULL,
    "product_url" VARCHAR(2048),
    "artwork" "WishlistArtwork" NOT NULL DEFAULT 'GENERIC',
    "purchase_status" "WishlistPurchaseStatus" NOT NULL DEFAULT 'SAVING',
    "purchased_at" TIMESTAMP(3),
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wishlist_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "savings_contributions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "goal_id" UUID NOT NULL,
    "period_id" UUID NOT NULL,
    "transaction_id" UUID NOT NULL,
    "kind" "ContributionKind" NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "contribution_date" DATE NOT NULL,
    "note" VARCHAR(240) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "savings_contributions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "internal_transfers" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "transaction_id" UUID NOT NULL,
    "contribution_id" UUID NOT NULL,
    "period_id" UUID NOT NULL,
    "goal_id" UUID NOT NULL,
    "from_account_id" UUID NOT NULL,
    "to_account_id" UUID NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "transfer_date" DATE NOT NULL,
    "reversal_of_transfer_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "internal_transfers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_events" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "action" VARCHAR(64) NOT NULL,
    "entity_type" VARCHAR(40) NOT NULL,
    "entity_id" UUID NOT NULL,
    "metadata" JSONB,
    "request_id" VARCHAR(64),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_records" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "scope" VARCHAR(100) NOT NULL,
    "key" VARCHAR(128) NOT NULL,
    "request_hash" VARCHAR(64) NOT NULL,
    "status" "IdempotencyStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "response_status" INTEGER,
    "response_body" JSONB,
    "resource_id" VARCHAR(64),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "idempotency_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_google_subject_key" ON "users"("google_subject");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "financial_accounts_user_id_type_idx" ON "financial_accounts"("user_id", "type");

-- CreateIndex
CREATE UNIQUE INDEX "financial_accounts_id_user_id_key" ON "financial_accounts"("id", "user_id");

-- CreateIndex
CREATE INDEX "financial_periods_user_id_status_idx" ON "financial_periods"("user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "financial_periods_user_id_period_key_key" ON "financial_periods"("user_id", "period_key");

-- CreateIndex
CREATE UNIQUE INDEX "financial_periods_user_id_start_date_key" ON "financial_periods"("user_id", "start_date");

-- CreateIndex
CREATE UNIQUE INDEX "financial_periods_id_user_id_key" ON "financial_periods"("id", "user_id");

-- CreateIndex
CREATE INDEX "transaction_categories_user_id_kind_idx" ON "transaction_categories"("user_id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "transaction_categories_user_id_slug_key" ON "transaction_categories"("user_id", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "transaction_categories_id_user_id_key" ON "transaction_categories"("id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "transactions_reversal_of_id_key" ON "transactions"("reversal_of_id");

-- CreateIndex
CREATE UNIQUE INDEX "transactions_corrects_transaction_id_key" ON "transactions"("corrects_transaction_id");

-- CreateIndex
CREATE INDEX "transactions_user_id_period_id_status_idx" ON "transactions"("user_id", "period_id", "status");

-- CreateIndex
CREATE INDEX "transactions_user_id_transaction_date_idx" ON "transactions"("user_id", "transaction_date");

-- CreateIndex
CREATE INDEX "transactions_user_id_category_id_status_idx" ON "transactions"("user_id", "category_id", "status");

-- CreateIndex
CREATE INDEX "transactions_user_id_type_status_idx" ON "transactions"("user_id", "type", "status");

-- CreateIndex
CREATE INDEX "transactions_user_id_idempotency_key_idx" ON "transactions"("user_id", "idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "transactions_id_user_id_key" ON "transactions"("id", "user_id");

-- CreateIndex
CREATE INDEX "budgets_user_id_period_id_idx" ON "budgets"("user_id", "period_id");

-- CreateIndex
CREATE UNIQUE INDEX "budgets_user_id_period_id_category_id_key" ON "budgets"("user_id", "period_id", "category_id");

-- CreateIndex
CREATE UNIQUE INDEX "budgets_id_user_id_key" ON "budgets"("id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "savings_goals_account_id_key" ON "savings_goals"("account_id");

-- CreateIndex
CREATE INDEX "savings_goals_user_id_bucket_idx" ON "savings_goals"("user_id", "bucket");

-- CreateIndex
CREATE UNIQUE INDEX "savings_goals_id_user_id_key" ON "savings_goals"("id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "savings_goals_account_id_user_id_key" ON "savings_goals"("account_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "savings_goals_id_account_id_user_id_key" ON "savings_goals"("id", "account_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "wishlist_items_goal_id_key" ON "wishlist_items"("goal_id");

-- CreateIndex
CREATE INDEX "wishlist_items_user_id_archived_at_idx" ON "wishlist_items"("user_id", "archived_at");

-- CreateIndex
CREATE UNIQUE INDEX "wishlist_items_id_user_id_key" ON "wishlist_items"("id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "wishlist_items_goal_id_user_id_key" ON "wishlist_items"("goal_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "savings_contributions_transaction_id_key" ON "savings_contributions"("transaction_id");

-- CreateIndex
CREATE INDEX "savings_contributions_user_id_goal_id_contribution_date_idx" ON "savings_contributions"("user_id", "goal_id", "contribution_date");

-- CreateIndex
CREATE INDEX "savings_contributions_user_id_period_id_idx" ON "savings_contributions"("user_id", "period_id");

-- CreateIndex
CREATE INDEX "savings_contributions_user_id_account_id_idx" ON "savings_contributions"("user_id", "account_id");

-- CreateIndex
CREATE UNIQUE INDEX "savings_contributions_id_user_id_key" ON "savings_contributions"("id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "savings_contributions_transaction_id_user_id_key" ON "savings_contributions"("transaction_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "internal_transfers_transaction_id_key" ON "internal_transfers"("transaction_id");

-- CreateIndex
CREATE UNIQUE INDEX "internal_transfers_contribution_id_key" ON "internal_transfers"("contribution_id");

-- CreateIndex
CREATE UNIQUE INDEX "internal_transfers_reversal_of_transfer_id_key" ON "internal_transfers"("reversal_of_transfer_id");

-- CreateIndex
CREATE INDEX "internal_transfers_user_id_transfer_date_idx" ON "internal_transfers"("user_id", "transfer_date");

-- CreateIndex
CREATE INDEX "internal_transfers_user_id_period_id_idx" ON "internal_transfers"("user_id", "period_id");

-- CreateIndex
CREATE INDEX "internal_transfers_user_id_goal_id_idx" ON "internal_transfers"("user_id", "goal_id");

-- CreateIndex
CREATE UNIQUE INDEX "internal_transfers_id_user_id_key" ON "internal_transfers"("id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "internal_transfers_transaction_id_user_id_key" ON "internal_transfers"("transaction_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "internal_transfers_contribution_id_user_id_key" ON "internal_transfers"("contribution_id", "user_id");

-- CreateIndex
CREATE INDEX "audit_events_user_id_created_at_idx" ON "audit_events"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_events_user_id_entity_type_entity_id_idx" ON "audit_events"("user_id", "entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "idempotency_records_user_id_created_at_idx" ON "idempotency_records"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_records_user_id_scope_key_key" ON "idempotency_records"("user_id", "scope", "key");

-- AddForeignKey
ALTER TABLE "financial_accounts" ADD CONSTRAINT "financial_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_periods" ADD CONSTRAINT "financial_periods_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transaction_categories" ADD CONSTRAINT "transaction_categories_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_account_id_user_id_fkey" FOREIGN KEY ("account_id", "user_id") REFERENCES "financial_accounts"("id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_period_id_user_id_fkey" FOREIGN KEY ("period_id", "user_id") REFERENCES "financial_periods"("id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_category_id_user_id_fkey" FOREIGN KEY ("category_id", "user_id") REFERENCES "transaction_categories"("id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_reversal_of_id_fkey" FOREIGN KEY ("reversal_of_id") REFERENCES "transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_corrects_transaction_id_fkey" FOREIGN KEY ("corrects_transaction_id") REFERENCES "transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_period_id_user_id_fkey" FOREIGN KEY ("period_id", "user_id") REFERENCES "financial_periods"("id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_category_id_user_id_fkey" FOREIGN KEY ("category_id", "user_id") REFERENCES "transaction_categories"("id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "savings_goals" ADD CONSTRAINT "savings_goals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "savings_goals" ADD CONSTRAINT "savings_goals_account_id_user_id_fkey" FOREIGN KEY ("account_id", "user_id") REFERENCES "financial_accounts"("id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wishlist_items" ADD CONSTRAINT "wishlist_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wishlist_items" ADD CONSTRAINT "wishlist_items_goal_id_user_id_fkey" FOREIGN KEY ("goal_id", "user_id") REFERENCES "savings_goals"("id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "savings_contributions" ADD CONSTRAINT "savings_contributions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "savings_contributions" ADD CONSTRAINT "savings_contributions_account_id_user_id_fkey" FOREIGN KEY ("account_id", "user_id") REFERENCES "financial_accounts"("id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "savings_contributions" ADD CONSTRAINT "savings_contributions_goal_id_account_id_user_id_fkey" FOREIGN KEY ("goal_id", "account_id", "user_id") REFERENCES "savings_goals"("id", "account_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "savings_contributions" ADD CONSTRAINT "savings_contributions_period_id_user_id_fkey" FOREIGN KEY ("period_id", "user_id") REFERENCES "financial_periods"("id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "savings_contributions" ADD CONSTRAINT "savings_contributions_transaction_id_user_id_fkey" FOREIGN KEY ("transaction_id", "user_id") REFERENCES "transactions"("id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internal_transfers" ADD CONSTRAINT "internal_transfers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internal_transfers" ADD CONSTRAINT "internal_transfers_transaction_id_user_id_fkey" FOREIGN KEY ("transaction_id", "user_id") REFERENCES "transactions"("id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internal_transfers" ADD CONSTRAINT "internal_transfers_contribution_id_user_id_fkey" FOREIGN KEY ("contribution_id", "user_id") REFERENCES "savings_contributions"("id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internal_transfers" ADD CONSTRAINT "internal_transfers_period_id_user_id_fkey" FOREIGN KEY ("period_id", "user_id") REFERENCES "financial_periods"("id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internal_transfers" ADD CONSTRAINT "internal_transfers_goal_id_user_id_fkey" FOREIGN KEY ("goal_id", "user_id") REFERENCES "savings_goals"("id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internal_transfers" ADD CONSTRAINT "internal_transfers_from_account_id_user_id_fkey" FOREIGN KEY ("from_account_id", "user_id") REFERENCES "financial_accounts"("id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internal_transfers" ADD CONSTRAINT "internal_transfers_to_account_id_user_id_fkey" FOREIGN KEY ("to_account_id", "user_id") REFERENCES "financial_accounts"("id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internal_transfers" ADD CONSTRAINT "internal_transfers_reversal_of_transfer_id_fkey" FOREIGN KEY ("reversal_of_transfer_id") REFERENCES "internal_transfers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idempotency_records" ADD CONSTRAINT "idempotency_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ═══════════════════════════════════════════════════════════════════════
-- Hand-reviewed integrity rules (not expressible in the Prisma schema DSL)
-- ═══════════════════════════════════════════════════════════════════════

-- One BANK, one SAVINGS_BIG and one SAVINGS_EMERGENCY account per user.
-- DREAM accounts are one-per-goal (enforced by savings_goals.account_id UNIQUE).
CREATE UNIQUE INDEX "financial_accounts_one_system_account_per_user"
  ON "financial_accounts" ("user_id", "type")
  WHERE "type" IN ('BANK', 'SAVINGS_BIG', 'SAVINGS_EMERGENCY');

-- Currencies are stored as ISO 4217 codes.
ALTER TABLE "financial_accounts"
  ADD CONSTRAINT "financial_accounts_currency_format" CHECK ("currency" ~ '^[A-Z]{3}$');
ALTER TABLE "users"
  ADD CONSTRAINT "users_currency_format" CHECK ("currency" ~ '^[A-Z]{3}$');

-- Financial periods: fixed 4th-to-3rd cycle, non-negative opening snapshot,
-- consistent closed state and a database-level guarantee that two periods of
-- the same user can never overlap.
ALTER TABLE "financial_periods"
  ADD CONSTRAINT "financial_periods_opening_balance_non_negative"
    CHECK ("opening_bank_balance_paise" >= 0),
  ADD CONSTRAINT "financial_periods_period_key_format"
    CHECK ("period_key" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  ADD CONSTRAINT "financial_periods_cycle_bounds"
    CHECK (
      EXTRACT(DAY FROM "start_date") = 4
      AND "end_date" = ("start_date" + INTERVAL '1 month - 1 day')::date
      AND to_char("start_date", 'YYYY-MM') = "period_key"
    ),
  ADD CONSTRAINT "financial_periods_closed_at_consistent"
    CHECK (
      ("status" = 'OPEN' AND "closed_at" IS NULL)
      OR ("status" = 'CLOSED' AND "closed_at" IS NOT NULL)
    ),
  ADD CONSTRAINT "financial_periods_end_after_start"
    CHECK ("end_date" > "start_date");

CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "financial_periods"
  ADD CONSTRAINT "financial_periods_no_overlap"
    EXCLUDE USING gist (
      "user_id" WITH =,
      daterange("start_date", "end_date", '[]') WITH &&
    );

-- Transactions: positive integer paise, transfer flag consistency and no
-- self-referencing chains.
ALTER TABLE "transactions"
  ADD CONSTRAINT "transactions_amount_positive"
    CHECK ("amount_paise" > 0),
  ADD CONSTRAINT "transactions_transfer_direction_matches_type"
    CHECK (
      ("type" = 'TRANSFER' AND "transfer_direction" IS NOT NULL)
      OR ("type" <> 'TRANSFER' AND "transfer_direction" IS NULL)
    ),
  ADD CONSTRAINT "transactions_no_self_reference"
    CHECK (
      ("reversal_of_id" IS NULL OR "reversal_of_id" <> "id")
      AND ("corrects_transaction_id" IS NULL OR "corrects_transaction_id" <> "id")
    ),
  ADD CONSTRAINT "transactions_reversal_or_correction_not_both"
    CHECK (NOT ("reversal_of_id" IS NOT NULL AND "corrects_transaction_id" IS NOT NULL));

-- Budgets: strictly positive limit.
ALTER TABLE "budgets"
  ADD CONSTRAINT "budgets_limit_positive"
    CHECK ("limit_paise" > 0);

-- Savings goals: exactly one BIG and one EMERGENCY goal per user; DREAM goals
-- are many. Emergency has no target, Dream always has a target, Big may have
-- a target set later.
CREATE UNIQUE INDEX "savings_goals_one_big_emergency_per_user"
  ON "savings_goals" ("user_id", "bucket")
  WHERE "bucket" IN ('BIG', 'EMERGENCY');

ALTER TABLE "savings_goals"
  ADD CONSTRAINT "savings_goals_target_checks"
    CHECK (
      ("target_amount_paise" IS NULL OR "target_amount_paise" > 0)
      AND ("bucket" <> 'EMERGENCY' OR "target_amount_paise" IS NULL)
      AND ("bucket" <> 'DREAM' OR "target_amount_paise" IS NOT NULL)
    );

-- Wishlist: positive price, consistent purchase state and unique active name
-- per user (case-insensitive).
ALTER TABLE "wishlist_items"
  ADD CONSTRAINT "wishlist_items_price_positive"
    CHECK ("price_paise" > 0),
  ADD CONSTRAINT "wishlist_items_purchased_consistent"
    CHECK (
      ("purchase_status" = 'PURCHASED' AND "purchased_at" IS NOT NULL)
      OR ("purchase_status" <> 'PURCHASED' AND "purchased_at" IS NULL)
    );

CREATE UNIQUE INDEX "wishlist_items_active_name_unique"
  ON "wishlist_items" ("user_id", lower("name"))
  WHERE "archived_at" IS NULL;

-- Savings movements: positive amounts, transfer source and destination differ.
ALTER TABLE "savings_contributions"
  ADD CONSTRAINT "savings_contributions_amount_positive"
    CHECK ("amount_paise" > 0);

ALTER TABLE "internal_transfers"
  ADD CONSTRAINT "internal_transfers_amount_positive"
    CHECK ("amount_paise" > 0),
  ADD CONSTRAINT "internal_transfers_distinct_accounts"
    CHECK ("from_account_id" <> "to_account_id");

-- Idempotency: a record is COMPLETED only with a stored response.
ALTER TABLE "idempotency_records"
  ADD CONSTRAINT "idempotency_records_completed_fields"
    CHECK (
      ("status" = 'IN_PROGRESS' AND "response_status" IS NULL AND "response_body" IS NULL)
      OR ("status" = 'COMPLETED' AND "response_status" IS NOT NULL AND "response_body" IS NOT NULL)
    );
