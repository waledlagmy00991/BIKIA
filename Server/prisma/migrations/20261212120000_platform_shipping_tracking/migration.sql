-- AlterTable
ALTER TABLE "Order" ADD COLUMN "shippingFee" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN "trackingToken" TEXT;

-- CreateTable
CREATE TABLE "ShippingRate" (
    "id" UUID NOT NULL,
    "country" TEXT NOT NULL,
    "fee" DECIMAL(12,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShippingRate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Order_trackingToken_key" ON "Order"("trackingToken");

-- CreateIndex
CREATE UNIQUE INDEX "ShippingRate_country_key" ON "ShippingRate"("country");
