CREATE TYPE "OrderStatus" AS ENUM ('ESCROW', 'DISPUTED', 'COMPLETED', 'REFUNDED', 'CANCELLED');
CREATE TYPE "DisputeStatus" AS ENUM ('OPEN', 'RESOLVED');
CREATE TYPE "DisputeResolution" AS ENUM ('SELLER_RELEASE', 'BUYER_REFUND');

ALTER TYPE "WalletTransactionType" ADD VALUE 'AUCTION_PAYMENT';
ALTER TYPE "WalletTransactionType" ADD VALUE 'ESCROW_LOCK';
ALTER TYPE "WalletTransactionType" ADD VALUE 'ESCROW_RELEASE';
ALTER TYPE "WalletTransactionType" ADD VALUE 'ESCROW_REFUND';
ALTER TYPE "WalletTransactionType" ADD VALUE 'DEPOSIT_RELEASE';
ALTER TYPE "WalletTransactionType" ADD VALUE 'DEPOSIT_FORFEITURE';
ALTER TYPE "WalletTransactionType" ADD VALUE 'INSPECTION_FEE_DEBIT';
ALTER TYPE "WalletTransactionType" ADD VALUE 'INSPECTION_FEE_CREDIT';

ALTER TABLE "Company" ADD COLUMN "isPlatformAccount" BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX "Company_single_platform_account_key"
    ON "Company" ("isPlatformAccount")
    WHERE "isPlatformAccount" = true;

ALTER TABLE "Wallet" ADD COLUMN "lockedBalance" DECIMAL(18,2) NOT NULL DEFAULT 0;
ALTER TABLE "Wallet" ADD CONSTRAINT "Wallet_locked_balance_nonnegative_check"
    CHECK ("lockedBalance" >= 0);

ALTER TABLE "CompanyDocument" ADD COLUMN "reviewedByAdminId" UUID;
ALTER TABLE "ListingReview" ADD COLUMN "reviewerAdminId" UUID;

CREATE TABLE "Order" (
    "id" UUID NOT NULL,
    "auctionId" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "winningBidId" UUID NOT NULL,
    "buyerCompanyId" UUID NOT NULL,
    "sellerCompanyId" UUID NOT NULL,
    "buyerUserId" UUID NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "escrowAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "quantity" DECIMAL(14,3) NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'ESCROW',
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "escrowReleaseAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "refundedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OrderDispute" (
    "id" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "openedById" UUID NOT NULL,
    "openedByCompanyId" UUID NOT NULL,
    "status" "DisputeStatus" NOT NULL DEFAULT 'OPEN',
    "reason" TEXT NOT NULL,
    "resolution" "DisputeResolution",
    "resolutionReason" TEXT,
    "resolvedById" UUID,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OrderDispute_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AdminAuditLog" (
    "id" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "resourceType" TEXT NOT NULL,
    "resourceId" TEXT,
    "reason" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AdminAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AdminNotification" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "eventKey" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "resourceType" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    "payload" JSONB,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AdminNotification_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "WalletTransaction"
    ADD COLUMN "orderId" UUID,
    ADD COLUMN "inspectionRequestId" UUID,
    ADD COLUMN "actorUserId" UUID,
    ADD COLUMN "lockedBalanceAfter" DECIMAL(18,2);

CREATE UNIQUE INDEX "Order_auctionId_key" ON "Order"("auctionId");
CREATE UNIQUE INDEX "Order_winningBidId_key" ON "Order"("winningBidId");
CREATE INDEX "Order_buyerCompanyId_status_createdAt_idx" ON "Order"("buyerCompanyId", "status", "createdAt");
CREATE INDEX "Order_sellerCompanyId_status_createdAt_idx" ON "Order"("sellerCompanyId", "status", "createdAt");
CREATE INDEX "Order_status_escrowReleaseAt_idx" ON "Order"("status", "escrowReleaseAt");

CREATE UNIQUE INDEX "OrderDispute_orderId_key" ON "OrderDispute"("orderId");
CREATE INDEX "OrderDispute_status_createdAt_idx" ON "OrderDispute"("status", "createdAt");
CREATE INDEX "OrderDispute_openedByCompanyId_createdAt_idx" ON "OrderDispute"("openedByCompanyId", "createdAt");

CREATE INDEX "AdminAuditLog_actorId_createdAt_idx" ON "AdminAuditLog"("actorId", "createdAt");
CREATE INDEX "AdminAuditLog_resourceType_resourceId_createdAt_idx" ON "AdminAuditLog"("resourceType", "resourceId", "createdAt");
CREATE INDEX "AdminAuditLog_action_createdAt_idx" ON "AdminAuditLog"("action", "createdAt");

CREATE UNIQUE INDEX "AdminNotification_userId_eventKey_key" ON "AdminNotification"("userId", "eventKey");
CREATE INDEX "AdminNotification_userId_readAt_createdAt_idx" ON "AdminNotification"("userId", "readAt", "createdAt");
CREATE INDEX "AdminNotification_resourceType_resourceId_idx" ON "AdminNotification"("resourceType", "resourceId");

CREATE INDEX "WalletTransaction_orderId_idx" ON "WalletTransaction"("orderId");
CREATE INDEX "WalletTransaction_inspectionRequestId_idx" ON "WalletTransaction"("inspectionRequestId");
CREATE INDEX "WalletTransaction_actorUserId_createdAt_idx" ON "WalletTransaction"("actorUserId", "createdAt");

ALTER TABLE "CompanyDocument"
    ADD CONSTRAINT "CompanyDocument_reviewedByAdminId_fkey"
    FOREIGN KEY ("reviewedByAdminId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ListingReview"
    ADD CONSTRAINT "ListingReview_reviewerAdminId_fkey"
    FOREIGN KEY ("reviewerAdminId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Order"
    ADD CONSTRAINT "Order_auctionId_fkey"
    FOREIGN KEY ("auctionId") REFERENCES "Auction"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "Order_listingId_fkey"
    FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "Order_winningBidId_fkey"
    FOREIGN KEY ("winningBidId") REFERENCES "Bid"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "Order_buyerCompanyId_fkey"
    FOREIGN KEY ("buyerCompanyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "Order_sellerCompanyId_fkey"
    FOREIGN KEY ("sellerCompanyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "Order_buyerUserId_fkey"
    FOREIGN KEY ("buyerUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OrderDispute"
    ADD CONSTRAINT "OrderDispute_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "OrderDispute_openedById_fkey"
    FOREIGN KEY ("openedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "OrderDispute_openedByCompanyId_fkey"
    FOREIGN KEY ("openedByCompanyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "OrderDispute_resolvedById_fkey"
    FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AdminAuditLog"
    ADD CONSTRAINT "AdminAuditLog_actorId_fkey"
    FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AdminNotification"
    ADD CONSTRAINT "AdminNotification_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WalletTransaction"
    ADD CONSTRAINT "WalletTransaction_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "WalletTransaction_inspectionRequestId_fkey"
    FOREIGN KEY ("inspectionRequestId") REFERENCES "InspectionRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "WalletTransaction_actorUserId_fkey"
    FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
