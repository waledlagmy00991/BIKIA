BEGIN;

CREATE TYPE "OrderShippingStatus" AS ENUM ('NOT_STARTED', 'PROCESSING', 'SHIPPED', 'DELIVERED');

ALTER TABLE "Order"
  ALTER COLUMN "auctionId" DROP NOT NULL,
  ALTER COLUMN "winningBidId" DROP NOT NULL,
  ALTER COLUMN "paidAt" DROP DEFAULT,
  ADD COLUMN "purchaseRequestId" UUID,
  ADD COLUMN "unitPrice" DECIMAL(12,2),
  ADD COLUMN "productSnapshot" JSONB,
  ADD COLUMN "shippingStatus" "OrderShippingStatus" NOT NULL DEFAULT 'NOT_STARTED',
  ADD COLUMN "shippingCarrier" TEXT,
  ADD COLUMN "trackingNumber" TEXT,
  ADD COLUMN "trackingUrl" TEXT,
  ADD COLUMN "shippedAt" TIMESTAMP(3),
  ADD COLUMN "deliveredAt" TIMESTAMP(3),
  ALTER COLUMN "escrowReleaseAt" DROP NOT NULL;

ALTER TABLE "PurchaseRequest"
  ADD COLUMN "paymentDeadline" TIMESTAMP(3),
  ADD COLUMN "responseReason" VARCHAR(2000),
  ADD COLUMN "inventoryReserved" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "UserNotification" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "eventKey" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "resourceType" TEXT,
  "resourceId" TEXT,
  "payload" JSONB,
  "readAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "UserNotification_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Order_purchaseRequestId_key" ON "Order"("purchaseRequestId");
CREATE INDEX "Order_status_shippingStatus_idx" ON "Order"("status", "shippingStatus");
CREATE INDEX "PurchaseRequest_status_paymentDeadline_idx" ON "PurchaseRequest"("status", "paymentDeadline");
CREATE INDEX "UserNotification_userId_readAt_createdAt_idx" ON "UserNotification"("userId", "readAt", "createdAt");
CREATE INDEX "UserNotification_resourceType_resourceId_idx" ON "UserNotification"("resourceType", "resourceId");
CREATE UNIQUE INDEX "UserNotification_userId_eventKey_key" ON "UserNotification"("userId", "eventKey");

ALTER TABLE "Order"
  ADD CONSTRAINT "Order_purchaseRequestId_fkey"
  FOREIGN KEY ("purchaseRequestId") REFERENCES "PurchaseRequest"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "UserNotification"
  ADD CONSTRAINT "UserNotification_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
