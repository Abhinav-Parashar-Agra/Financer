-- Single local owner identity for the personal, loopback-only Financer app.
--
-- Existing financial records stay attached to the existing user row; only a
-- marker column is added and the oldest existing user becomes the owner when
-- one exists. The partial unique index enforces at most one local owner.

ALTER TABLE "users" ADD COLUMN "is_local_owner" BOOLEAN NOT NULL DEFAULT false;

UPDATE "users"
SET "is_local_owner" = true
WHERE "id" = (
    SELECT "id" FROM "users" ORDER BY "created_at" ASC, "id" ASC LIMIT 1
);

CREATE UNIQUE INDEX "users_single_local_owner_idx"
ON "users" ("is_local_owner")
WHERE "is_local_owner" = true;

-- Google OAuth is no longer used. The legacy column was nullable and empty in
-- all existing data; remove its unique index and column cleanly.
DROP INDEX "users_google_subject_key";
ALTER TABLE "users" DROP COLUMN "google_subject";
