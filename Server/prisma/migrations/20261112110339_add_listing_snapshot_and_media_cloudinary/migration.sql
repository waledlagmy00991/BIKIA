-- AlterEnum
ALTER TYPE "PurchaseRequestStatus" ADD VALUE 'PAID';

-- AlterTable
ALTER TABLE "ListingMedia" ADD COLUMN     "publicId" TEXT,
ADD COLUMN     "resourceType" TEXT;

-- AlterTable
ALTER TABLE "PurchaseRequest" ADD COLUMN     "listingSnapshot" JSONB;
