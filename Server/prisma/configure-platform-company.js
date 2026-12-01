import { prisma } from "../src/config/db.js";

const isUuid = (value) =>
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

const main = async () => {
    const companyId = process.env.PLATFORM_COMPANY_ID;
    if (!isUuid(companyId)) {
        throw new Error("Set PLATFORM_COMPANY_ID to the UUID of an existing dedicated company.");
    }

    await prisma.$transaction(async (tx) => {
        const company = await tx.company.findUnique({
            where: { id: companyId },
            include: {
                wallet: {
                    include: { _count: { select: { transactions: true } } },
                },
                users: {
                    select: { roles: { select: { name: true } } },
                },
                _count: {
                    select: {
                        listings: true,
                        purchaseRequests: true,
                        bids: true,
                        auctionDeposits: true,
                        inspectionRequests: true,
                        coinPurchases: true,
                        buyerOrders: true,
                        sellerOrders: true,
                        invitations: true,
                    },
                },
            },
        });

        if (!company) {
            throw new Error("PLATFORM_COMPANY_ID does not identify an existing company.");
        }

        const otherPlatform = await tx.company.findFirst({
            where: { isPlatformAccount: true, id: { not: companyId } },
            select: { id: true },
        });
        if (otherPlatform) {
            throw new Error("Another platform company is already configured.");
        }

        const usedInMarketplace = Object.values(company._count).some((count) => count > 0);
        const hasNonPlatformMember = company.users.some((user) =>
            user.roles.length !== 1 || user.roles[0].name !== "SITE_ADMIN"
        );
        const existingWalletHasActivity =
            company.wallet &&
            (
                Number(company.wallet.balance) !== 0 ||
                Number(company.wallet.lockedBalance) !== 0 ||
                company.wallet._count.transactions > 0
            );

        if (
            usedInMarketplace ||
            hasNonPlatformMember ||
            (!company.isPlatformAccount && existingWalletHasActivity)
        ) {
            throw new Error(
                "The company is not dedicated: it has marketplace activity, non-SITE_ADMIN members, or wallet funds."
            );
        }

        await tx.company.update({
            where: { id: companyId },
            data: { isPlatformAccount: true },
        });
        await tx.wallet.upsert({
            where: { companyId },
            create: { companyId, balance: 0, lockedBalance: 0 },
            update: {},
        });
    });

    console.log(`Platform company configured: ${companyId}`);
};

main()
    .catch((error) => {
        console.error("Could not configure platform company:", error.message);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
