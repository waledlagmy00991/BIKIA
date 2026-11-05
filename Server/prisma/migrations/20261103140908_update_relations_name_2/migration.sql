/*
  Warnings:

  - You are about to alter the column `minimumOrderQuantity` on the `Listing` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(14,3)`.
  - You are about to drop the column `CompanyId` on the `User` table. All the data in the column will be lost.
  - Made the column `updatedAt` on table `Company` required. This step will fail if there are existing NULL values in that column.
  - Made the column `updatedAt` on table `Role` required. This step will fail if there are existing NULL values in that column.
  - Added the required column `companyId` to the `User` table without a default value. This is not possible if the table is not empty.
  - Made the column `updatedAt` on table `User` required. This step will fail if there are existing NULL values in that column.

*/
-- DropForeignKey
ALTER TABLE "User" DROP CONSTRAINT "User_CompanyId_fkey";

-- AlterTable
ALTER TABLE "Company" ALTER COLUMN "updatedAt" SET NOT NULL;

-- AlterTable
ALTER TABLE "Listing" ALTER COLUMN "minimumOrderQuantity" SET DATA TYPE DECIMAL(14,3);

-- AlterTable
ALTER TABLE "Role" ALTER COLUMN "updatedAt" SET NOT NULL;

-- AlterTable
ALTER TABLE "User" DROP COLUMN "CompanyId",
ADD COLUMN     "companyId" UUID NOT NULL,
ALTER COLUMN "updatedAt" SET NOT NULL;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
