ALTER TABLE "UserNotification"
ADD COLUMN "deletedAt" TIMESTAMP(3);

ALTER TABLE "AdminNotification"
ADD COLUMN "deletedAt" TIMESTAMP(3);

CREATE INDEX "UserNotification_userId_deletedAt_createdAt_idx"
ON "UserNotification"("userId", "deletedAt", "createdAt");

CREATE INDEX "AdminNotification_userId_deletedAt_createdAt_idx"
ON "AdminNotification"("userId", "deletedAt", "createdAt");
