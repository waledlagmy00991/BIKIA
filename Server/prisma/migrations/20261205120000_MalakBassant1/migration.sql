ALTER TYPE "ShippingResponsibility" ADD VALUE IF NOT EXISTS 'PLATFORM';
ALTER TYPE "WalletTransactionType" ADD VALUE IF NOT EXISTS 'TRANSFER_FEE';

CREATE TABLE "Conversation" (
    "id" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "buyerCompanyId" UUID NOT NULL,
    "sellerCompanyId" UUID NOT NULL,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Conversation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ChatMessage" (
    "id" UUID NOT NULL,
    "conversationId" UUID NOT NULL,
    "senderId" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChatMessage_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "SupportTicket" ADD COLUMN "orderId" UUID;
ALTER TABLE "WalletTransfer" ADD COLUMN "feeAmount" DECIMAL(18,2) NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX "Conversation_orderId_key" ON "Conversation"("orderId");
CREATE INDEX "Conversation_buyerCompanyId_updatedAt_idx" ON "Conversation"("buyerCompanyId", "updatedAt");
CREATE INDEX "Conversation_sellerCompanyId_updatedAt_idx" ON "Conversation"("sellerCompanyId", "updatedAt");
CREATE INDEX "ChatMessage_conversationId_createdAt_idx" ON "ChatMessage"("conversationId", "createdAt");
CREATE INDEX "SupportTicket_orderId_idx" ON "SupportTicket"("orderId");

ALTER TABLE "Conversation"
    ADD CONSTRAINT "Conversation_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "Conversation_buyerCompanyId_fkey"
    FOREIGN KEY ("buyerCompanyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "Conversation_sellerCompanyId_fkey"
    FOREIGN KEY ("sellerCompanyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChatMessage"
    ADD CONSTRAINT "ChatMessage_conversationId_fkey"
    FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "ChatMessage_senderId_fkey"
    FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SupportTicket"
    ADD CONSTRAINT "SupportTicket_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
