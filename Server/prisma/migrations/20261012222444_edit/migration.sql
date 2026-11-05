-- AlterEnum
ALTER TYPE "VerificationStatus" ADD VALUE 'NOT_SUBMITTED';

-- AlterTable
ALTER TABLE "Company" ALTER COLUMN "verificationStatus" SET DEFAULT 'NOT_SUBMITTED';
