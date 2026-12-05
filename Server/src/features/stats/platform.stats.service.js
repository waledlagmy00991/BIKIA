import { prisma } from "../../config/db.js";
import { getPlatformWallet } from "../auction/platform.company.service.js";

const PAID_ORDER_STATUSES = ["ESCROW", "DISPUTED", "COMPLETED"];
const LIVE_AUCTION_STATUSES = ["ACTIVE", "SCHEDULED"];
const EARNING_TYPES = ["PLATFORM_FEE", "TRANSFER_FEE"];

const sumAmount = (value) => Number(value ?? 0);

const getPlatformEarnings = async (db) => {
    try {
        const { wallet } = await getPlatformWallet(db);
        const aggregate = await db.walletTransaction.aggregate({
            where: { walletId: wallet.id, type: { in: EARNING_TYPES } },
            _sum: { amount: true },
        });
        return sumAmount(aggregate._sum.amount);
    } catch {
        return null;
    }
};

const getPlatformStats = async (db = prisma) => {
    const [users, publishedListings, liveAuctions, completedOrders, traded, platformEarnings] = await Promise.all([
        db.user.count(),
        db.listing.count({ where: { status: "PUBLISHED" } }),
        db.auction.count({ where: { status: { in: LIVE_AUCTION_STATUSES } } }),
        db.order.count({ where: { status: "COMPLETED" } }),
        db.order.aggregate({
            where: { status: { in: PAID_ORDER_STATUSES } },
            _sum: { amount: true },
        }),
        getPlatformEarnings(db),
    ]);

    return {
        users,
        publishedListings,
        liveAuctions,
        completedOrders,
        tradedValue: sumAmount(traded._sum.amount),
        platformEarnings,
    };
};

export { getPlatformStats };
