import { prisma } from "../../config/db.js";
import { getPlatformWallet } from "../auction/platform.company.service.js";

const PAID_ORDER_STATUSES = ["ESCROW", "DISPUTED", "COMPLETED"];
const LIVE_AUCTION_STATUSES = ["ACTIVE", "SCHEDULED"];
const EARNING_TYPES = ["PLATFORM_FEE", "TRANSFER_FEE"];
const MONTHS = 6;
const WINDOW_DAYS = 30;

const sumAmount = (value) => Number(value ?? 0);

const monthWindow = () => {
    const now = new Date();
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (MONTHS - 1), 1));
    const keys = Array.from({ length: MONTHS }, (_, index) =>
        new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + index, 1)).toISOString().slice(0, 7)
    );
    return { start, keys };
};

const recentWindow = () => {
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    return {
        recentStart: new Date(now - WINDOW_DAYS * day),
        priorStart: new Date(now - WINDOW_DAYS * 2 * day),
    };
};

const trendSql = ({ table, aggregate, cast, where = "" }) => `
    WITH monthly AS (
        SELECT to_char(date_trunc('month', "createdAt"), 'YYYY-MM') AS bucket,
               CAST(COALESCE(${aggregate}, 0) AS ${cast}) AS total
        FROM ${table}
        WHERE "createdAt" >= $1 ${where}
        GROUP BY 1
    ), windows AS (
        SELECT CAST(COALESCE(${aggregate} FILTER (WHERE "createdAt" >= $2), 0) AS ${cast}) AS recent,
               CAST(COALESCE(${aggregate} FILTER (WHERE "createdAt" >= $3 AND "createdAt" < $2), 0) AS ${cast}) AS prior
        FROM ${table}
        WHERE "createdAt" >= $3 ${where}
    )
    SELECT monthly.bucket, monthly.total, windows.recent, windows.prior
    FROM monthly CROSS JOIN windows`;

const TREND_SQL = {
    users: trendSql({ table: `"User"`, aggregate: `COUNT(*)`, cast: "int" }),
    publishedListings: trendSql({
        table: `"Listing"`,
        aggregate: `COUNT(*)`,
        cast: "int",
        where: `AND "status" = 'PUBLISHED'`,
    }),
    liveAuctions: trendSql({
        table: `"Auction"`,
        aggregate: `COUNT(*)`,
        cast: "int",
        where: `AND "status" IN ('ACTIVE', 'SCHEDULED')`,
    }),
    completedOrders: trendSql({
        table: `"Order"`,
        aggregate: `COUNT(*)`,
        cast: "int",
        where: `AND "status" = 'COMPLETED'`,
    }),
    tradedValue: trendSql({
        table: `"Order"`,
        aggregate: `SUM("amount")`,
        cast: "float8",
        where: `AND "status" IN ('ESCROW', 'DISPUTED', 'COMPLETED')`,
    }),
    platformEarnings: trendSql({
        table: `"WalletTransaction"`,
        aggregate: `SUM("amount")`,
        cast: "float8",
        where: `AND "walletId" = $4 AND "type" IN ('PLATFORM_FEE', 'TRANSFER_FEE')`,
    }),
};

const readTrend = async (db, sql, params, keys) => {
    try {
        const rows = (await db.$queryRawUnsafe(sql, ...params)) ?? [];
        const totals = new Map(rows.map((row) => [row.bucket, sumAmount(row.total)]));
        const [first] = rows;
        return {
            series: keys.map((key) => totals.get(key) ?? 0),
            recent: sumAmount(first?.recent),
            prior: sumAmount(first?.prior),
        };
    } catch {
        return null;
    }
};

const getPlatformWalletSafe = async (db) => {
    try {
        const { wallet } = await getPlatformWallet(db);
        return wallet;
    } catch {
        return null;
    }
};

const getPlatformStats = async (db = prisma) => {
    const { start, keys } = monthWindow();
    const { recentStart, priorStart } = recentWindow();
    const wallet = await getPlatformWalletSafe(db);
    const params = [start, recentStart, priorStart];

    const [
        users,
        publishedListings,
        liveAuctions,
        completedOrders,
        traded,
        earnings,
        usersTrend,
        listingsTrend,
        auctionsTrend,
        ordersTrend,
        volumeTrend,
        earningsTrend,
    ] = await Promise.all([
        db.user.count(),
        db.listing.count({ where: { status: "PUBLISHED" } }),
        db.auction.count({ where: { status: { in: LIVE_AUCTION_STATUSES } } }),
        db.order.count({ where: { status: "COMPLETED" } }),
        db.order.aggregate({ where: { status: { in: PAID_ORDER_STATUSES } }, _sum: { amount: true } }),
        wallet
            ? db.walletTransaction.aggregate({
                  where: { walletId: wallet.id, type: { in: EARNING_TYPES } },
                  _sum: { amount: true },
              })
            : null,
        readTrend(db, TREND_SQL.users, params, keys),
        readTrend(db, TREND_SQL.publishedListings, params, keys),
        readTrend(db, TREND_SQL.liveAuctions, params, keys),
        readTrend(db, TREND_SQL.completedOrders, params, keys),
        readTrend(db, TREND_SQL.tradedValue, params, keys),
        wallet ? readTrend(db, TREND_SQL.platformEarnings, [...params, wallet.id], keys) : null,
    ]);

    const trends = {
        users: usersTrend,
        publishedListings: listingsTrend,
        liveAuctions: auctionsTrend,
        completedOrders: ordersTrend,
        tradedValue: volumeTrend,
        platformEarnings: earningsTrend,
    };

    return {
        users,
        publishedListings,
        liveAuctions,
        completedOrders,
        tradedValue: sumAmount(traded._sum.amount),
        platformEarnings: wallet ? sumAmount(earnings._sum.amount) : null,
        trends: Object.fromEntries(Object.entries(trends).map(([key, trend]) => [key, trend?.series ?? null])),
        comparison: Object.fromEntries(
            Object.entries(trends).map(([key, trend]) => [
                key,
                trend ? { recent: trend.recent, prior: trend.prior } : null,
            ])
        ),
    };
};

export { getPlatformStats };
