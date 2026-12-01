-- CreateEnum
CREATE TYPE "CoinPurchaseStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "WalletTransactionType" AS ENUM ('PURCHASE_CREDIT', 'PURCHASE_REFUND', 'DEPOSIT_PAYMENT', 'DEPOSIT_REFUND', 'ADMIN_CREDIT', 'ADMIN_DEBIT');

-- CreateTable
CREATE TABLE "Wallet" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "balance" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Wallet_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Wallet_balance_nonnegative_check" CHECK ("balance" >= 0)
);

-- CreateTable
CREATE TABLE "CoinPurchase" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "purchasedById" UUID NOT NULL,
    "amountEgp" DECIMAL(12,2) NOT NULL,
    "spxAmount" DECIMAL(12,2) NOT NULL,
    "paymentProvider" TEXT NOT NULL DEFAULT 'PAYMOB',
    "providerPaymentId" TEXT,
    "providerOrderId" TEXT,
    "providerTransactionId" TEXT,
    "status" "CoinPurchaseStatus" NOT NULL DEFAULT 'PENDING',
    "paidAt" TIMESTAMP(3),
    "failureReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CoinPurchase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WalletTransaction" (
    "id" UUID NOT NULL,
    "walletId" UUID NOT NULL,
    "coinPurchaseId" UUID,
    "auctionDepositId" UUID,
    "type" "WalletTransactionType" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "balanceAfter" DECIMAL(18,2) NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WalletTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Wallet_companyId_key" ON "Wallet"("companyId");
CREATE UNIQUE INDEX "CoinPurchase_providerPaymentId_key" ON "CoinPurchase"("providerPaymentId");
CREATE UNIQUE INDEX "CoinPurchase_providerOrderId_key" ON "CoinPurchase"("providerOrderId");
CREATE UNIQUE INDEX "CoinPurchase_providerTransactionId_key" ON "CoinPurchase"("providerTransactionId");
CREATE UNIQUE INDEX "WalletTransaction_idempotencyKey_key" ON "WalletTransaction"("idempotencyKey");
CREATE INDEX "CoinPurchase_companyId_status_createdAt_idx" ON "CoinPurchase"("companyId", "status", "createdAt");
CREATE INDEX "CoinPurchase_purchasedById_createdAt_idx" ON "CoinPurchase"("purchasedById", "createdAt");
CREATE INDEX "WalletTransaction_walletId_createdAt_idx" ON "WalletTransaction"("walletId", "createdAt");
CREATE INDEX "WalletTransaction_coinPurchaseId_idx" ON "WalletTransaction"("coinPurchaseId");
CREATE INDEX "WalletTransaction_auctionDepositId_idx" ON "WalletTransaction"("auctionDepositId");

-- AddForeignKey
ALTER TABLE "Wallet" ADD CONSTRAINT "Wallet_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CoinPurchase" ADD CONSTRAINT "CoinPurchase_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CoinPurchase" ADD CONSTRAINT "CoinPurchase_purchasedById_fkey" FOREIGN KEY ("purchasedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WalletTransaction" ADD CONSTRAINT "WalletTransaction_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "Wallet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WalletTransaction" ADD CONSTRAINT "WalletTransaction_coinPurchaseId_fkey" FOREIGN KEY ("coinPurchaseId") REFERENCES "CoinPurchase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WalletTransaction" ADD CONSTRAINT "WalletTransaction_auctionDepositId_fkey" FOREIGN KEY ("auctionDepositId") REFERENCES "AuctionDeposit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
