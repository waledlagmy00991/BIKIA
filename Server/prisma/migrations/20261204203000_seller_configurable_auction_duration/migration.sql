ALTER TABLE "Auction"
    ADD COLUMN "durationDays" INTEGER NOT NULL DEFAULT 2,
    ADD COLUMN "startedAt" TIMESTAMP(3);

UPDATE "Auction"
SET "endsAt" = NULL,
    "originalEndsAt" = NULL
WHERE "status" = 'SCHEDULED';

UPDATE "Auction"
SET "startedAt" = "startsAt"
WHERE "status" = 'ACTIVE'
  AND "startedAt" IS NULL;
