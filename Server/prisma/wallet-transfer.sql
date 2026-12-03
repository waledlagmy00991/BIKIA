ALTER TYPE "WalletTransactionType" ADD VALUE IF NOT EXISTS 'TRANSFER_SENT';
ALTER TYPE "WalletTransactionType" ADD VALUE IF NOT EXISTS 'TRANSFER_RECEIVED';

CREATE TABLE IF NOT EXISTS "WalletTransfer" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "idempotencyKey" TEXT NOT NULL,
    "fromWalletId" UUID NOT NULL,
    "toWalletId" UUID NOT NULL,
    "fromCompanyId" UUID NOT NULL,
    "toCompanyId" UUID NOT NULL,
    "fromUserId" UUID NOT NULL,
    "toUserId" UUID NOT NULL,
    "fromUserName" TEXT NOT NULL,
    "toUserName" TEXT NOT NULL,
    "fromCompanyName" TEXT NOT NULL,
    "toCompanyName" TEXT NOT NULL,
    "toUserEmail" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'COMPLETED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WalletTransfer_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "WalletTransfer_idempotencyKey_key" ON "WalletTransfer"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "WalletTransfer_fromWalletId_createdAt_idx" ON "WalletTransfer"("fromWalletId", "createdAt");
CREATE INDEX IF NOT EXISTS "WalletTransfer_toWalletId_createdAt_idx" ON "WalletTransfer"("toWalletId", "createdAt");
CREATE INDEX IF NOT EXISTS "WalletTransfer_fromCompanyId_createdAt_idx" ON "WalletTransfer"("fromCompanyId", "createdAt");
CREATE INDEX IF NOT EXISTS "WalletTransfer_toCompanyId_createdAt_idx" ON "WalletTransfer"("toCompanyId", "createdAt");
