import assert from "node:assert/strict";
import { test } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../src/config/db.js";
import {
    calculateBidIncrement,
    calculateDeposit,
} from "../src/features/auction/auction.service.js";
import {
    placeBid,
    processAuctionDeadlines,
    releaseMatureEscrows,
} from "../src/features/auction/auction.lifecycle.service.js";
import { getPlatformWallet } from "../src/features/auction/platform.company.service.js";
import adminRoutes from "../src/features/admin/admin.routes.js";
import auctionRoutes from "../src/features/auction/auction.routes.js";
import { resolveAdminDispute } from "../src/features/admin/site.admin.service.js";

const PLATFORM_COMPANY_ID = "b1c2d3e4-0123-4567-89ab-cdef01234567";

const minorUnits = (value) => {
    const [whole, fraction = ""] = String(value).split(".");
    return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
};

const formatMinorUnits = (value) =>
    `${value / 100n}.${String(value % 100n).padStart(2, "0")}`;

const makeBidDb = ({ now, existingDeposit = true } = {}) => {
    const state = {
        bids: [],
        auction: {
            id: "auction-1",
            status: "ACTIVE",
            startsAt: new Date(now.getTime() - 60_000),
            endsAt: new Date(now.getTime() + 2 * 60_000),
            startingPrice: 100,
            minimumBidIncrement: 10,
            listing: { companyId: "seller-company", status: "PUBLISHED" },
            deposits: existingDeposit
                ? [{ companyId: "buyer-company", status: "PAID" }]
                : [],
        },
    };

    const db = {
        async $queryRaw() {},
        async $transaction(callback) {
            return callback(db);
        },
        company: {
            async findUnique({ where }) {
                return { id: where.id, isPlatformAccount: false };
            },
        },
        user: {
            async findUnique() {
                return {
                    id: "buyer-user",
                    companyId: "buyer-company",
                    status: "ACTIVE",
                    roles: [{ name: "BUYER" }],
                    company: {
                        id: "buyer-company",
                        verificationStatus: "VERIFIED",
                        isPlatformAccount: false,
                    },
                };
            },
            async findMany() {
                return [];
            },
        },
        userNotification: {
            async createMany({ data }) {
                return { count: data.length };
            },
        },
        auction: {
            async findUnique() {
                return state.auction;
            },
            async update({ data }) {
                Object.assign(state.auction, data);
                return state.auction;
            },
        },
        bid: {
            async findFirst() {
                return state.bids[0] || null;
            },
            async create({ data }) {
                const bid = { id: `bid-${state.bids.length + 1}`, ...data };
                state.bids.push(bid);
                return bid;
            },
        },
    };

    return { db, state };
};

const makeEscrowDb = ({ status, escrowAmount, releaseAt }) => {
    const state = {
        order: {
            id: "order-1",
            buyerCompanyId: "buyer-company",
            sellerCompanyId: "seller-company",
            buyerUserId: "buyer-user",
            amount: escrowAmount,
            escrowAmount,
            escrowReleaseAt: releaseAt,
            status,
        },
        dispute: {
            id: "dispute-1",
            orderId: "order-1",
            status: "OPEN",
            order: null,
        },
        platformWallet: {
            id: "platform-wallet",
            companyId: PLATFORM_COMPANY_ID,
            balanceMinor: 0n,
            lockedBalanceMinor: minorUnits(escrowAmount),
        },
        companyWallets: new Map(),
        transactions: [],
        auditLogs: [],
    };

    const walletRecord = (where) => {
        if (where.id) {
            return [state.platformWallet, ...state.companyWallets.values()]
                .find((wallet) => wallet.id === where.id) || null;
        }
        if (where.companyId === PLATFORM_COMPANY_ID) return state.platformWallet;
        return state.companyWallets.get(where.companyId) || null;
    };
    const toPrismaWallet = (wallet) => wallet && ({
        id: wallet.id,
        companyId: wallet.companyId,
        balance: formatMinorUnits(wallet.balanceMinor),
        lockedBalance: formatMinorUnits(wallet.lockedBalanceMinor),
    });

    const db = {
        async $queryRaw() {},
        async $transaction(callback) {
            return callback(db);
        },
        company: {
            async findUnique({ where }) {
                if (where.id !== PLATFORM_COMPANY_ID) return null;
                return {
                    id: PLATFORM_COMPANY_ID,
                    isPlatformAccount: true,
                    wallet: toPrismaWallet(state.platformWallet),
                    users: [],
                };
            },
        },
        user: {
            async findMany() {
                return [];
            },
        },
        userNotification: {
            async createMany({ data }) {
                return { count: data.length };
            },
        },
        wallet: {
            async findUnique({ where }) {
                return toPrismaWallet(walletRecord(where));
            },
            async create({ data }) {
                const wallet = {
                    id: `wallet-${data.companyId}`,
                    companyId: data.companyId,
                    balanceMinor: minorUnits(data.balance),
                    lockedBalanceMinor: 0n,
                };
                state.companyWallets.set(data.companyId, wallet);
                return toPrismaWallet(wallet);
            },
            async update({ where, data }) {
                const wallet = walletRecord(where);
                if (!wallet) throw new Error("wallet not found");
                if (data.balance?.increment !== undefined) {
                    wallet.balanceMinor += minorUnits(data.balance.increment);
                }
                if (data.lockedBalance?.increment !== undefined) {
                    wallet.lockedBalanceMinor += minorUnits(data.lockedBalance.increment);
                }
                if (data.lockedBalance?.decrement !== undefined) {
                    wallet.lockedBalanceMinor -= minorUnits(data.lockedBalance.decrement);
                }
                return toPrismaWallet(wallet);
            },
            async updateMany({ where, data }) {
                const wallet = walletRecord(where);
                if (
                    !wallet ||
                    wallet.lockedBalanceMinor < minorUnits(where.lockedBalance.gte)
                ) {
                    return { count: 0 };
                }
                wallet.lockedBalanceMinor -= minorUnits(data.lockedBalance.decrement);
                return { count: 1 };
            },
        },
        walletTransaction: {
            async create({ data }) {
                state.transactions.push(data);
                return data;
            },
        },
        order: {
            async findMany() {
                return state.order.status === "ESCROW" ? [{ id: state.order.id }] : [];
            },
            async findUnique() {
                return { ...state.order };
            },
            async update({ data }) {
                Object.assign(state.order, data);
                return { ...state.order };
            },
        },
        orderDispute: {
            async findUnique({ select, include }) {
                if (select?.orderId) return { orderId: state.dispute.orderId };
                if (include?.order) {
                    return { ...state.dispute, order: { ...state.order } };
                }
                return { ...state.dispute };
            },
            async update({ data }) {
                Object.assign(state.dispute, data);
                return { ...state.dispute };
            },
        },
        adminAuditLog: {
            async create({ data }) {
                state.auditLogs.push(data);
                return data;
            },
        },
    };

    return { db, state };
};

test("auction deposit and bid increment calculations scale with starting price", () => {
    assert.equal(calculateDeposit(1).toString(), "10");
    assert.equal(calculateDeposit(1_000).toString(), "80");
    assert.equal(calculateDeposit(10_000).toString(), "750");
    assert.equal(calculateBidIncrement(999), 100);
    assert.equal(calculateBidIncrement(10_000), 1_000);
});

test("a paid auction participant can bid and the anti-sniping window extends the end", async () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    const { db, state } = makeBidDb({ now });

    const result = await placeBid({
        auctionId: "auction-1",
        amount: 110,
        userId: "buyer-user",
        companyId: "buyer-company",
        db,
        now,
    });

    assert.equal(result.bid.amount.toString(), "110");
    assert.equal(result.minimumNextBid, "120.00");
    assert.equal(state.bids.length, 1);
    assert.equal(
        state.auction.endsAt.getTime(),
        now.getTime() + 5 * 60_000
    );
});

test("bids that do not increase by the auction increment step are rejected", async () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    const { db, state } = makeBidDb({ now });

    await assert.rejects(
        placeBid({
            auctionId: "auction-1",
            amount: 115,
            userId: "buyer-user",
            companyId: "buyer-company",
            db,
            now,
        }),
        { status: 400 }
    );
    assert.equal(state.bids.length, 0);
});

test("an auction participant without a paid deposit cannot place a bid", async () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    const { db, state } = makeBidDb({ now, existingDeposit: false });

    await assert.rejects(
        placeBid({
            auctionId: "auction-1",
            amount: 110,
            userId: "buyer-user",
            companyId: "buyer-company",
            db,
            now,
        }),
        { status: 403 }
    );
    assert.equal(state.bids.length, 0);
});

test("auction deadlines start scheduled auctions and close active auctions without bids", async () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    const auctions = new Map([
        ["scheduled", {
            id: "scheduled",
            status: "SCHEDULED",
            startsAt: new Date(now.getTime() - 1_000),
            endsAt: null,
            originalEndsAt: null,
            listing: { status: "PUBLISHED" },
            deposits: [],
        }],
        ["active", {
            id: "active",
            status: "ACTIVE",
            startsAt: new Date(now.getTime() - 60_000),
            endsAt: new Date(now.getTime() - 1_000),
            listing: { status: "PUBLISHED" },
            deposits: [],
        }],
    ]);
    const db = {
        async $queryRaw() {},
        async $transaction(callback) {
            return callback(db);
        },
        auction: {
            async findMany() {
                return [
                    { id: "scheduled", status: "SCHEDULED" },
                    { id: "active", status: "ACTIVE" },
                ];
            },
            async findUnique({ where }) {
                return auctions.get(where.id);
            },
            async update({ where, data }) {
                const auction = auctions.get(where.id);
                Object.assign(auction, data);
                return auction;
            },
        },
        bid: {
            async findFirst() {
                return null;
            },
        },
        user: {
            async findMany() {
                return [];
            },
        },
        userNotification: {
            async createMany({ data }) {
                return { count: data.length };
            },
        },
    };

    assert.equal(await processAuctionDeadlines({ db, now }), 2);
    assert.equal(auctions.get("scheduled").status, "ACTIVE");
    assert.equal(auctions.get("active").status, "NO_SALE");
});

test("platform wallet configuration fails closed when the company ID is missing", async () => {
    await assert.rejects(
        getPlatformWallet({}, {}),
        { status: 503 }
    );
});

test("mature escrow is released once with a seller credit and balanced ledger", async (t) => {
    const previousPlatformId = process.env.PLATFORM_COMPANY_ID;
    process.env.PLATFORM_COMPANY_ID = PLATFORM_COMPANY_ID;
    t.after(() => {
        if (previousPlatformId === undefined) {
            delete process.env.PLATFORM_COMPANY_ID;
        } else {
            process.env.PLATFORM_COMPANY_ID = previousPlatformId;
        }
    });
    const now = new Date("2026-11-30T12:00:00.000Z");
    const { db, state } = makeEscrowDb({
        status: "ESCROW",
        escrowAmount: "125.00",
        releaseAt: new Date(now.getTime() - 1_000),
    });

    assert.equal(await releaseMatureEscrows({ db, now }), 1);
    assert.equal(await releaseMatureEscrows({ db, now }), 0);
    assert.equal(state.order.status, "COMPLETED");
    assert.equal(state.order.escrowAmount, 0);
    assert.equal(state.platformWallet.lockedBalanceMinor, 0n);
    assert.equal(state.platformWallet.balanceMinor, 1_250n);
    assert.equal(
        state.companyWallets.get("seller-company").balanceMinor,
        11_250n
    );
    assert.equal(state.transactions.length, 3);
});

test("SITE_ADMIN dispute resolution for the seller keeps the platform fee", async (t) => {
    const previousPlatformId = process.env.PLATFORM_COMPANY_ID;
    process.env.PLATFORM_COMPANY_ID = PLATFORM_COMPANY_ID;
    t.after(() => {
        if (previousPlatformId === undefined) {
            delete process.env.PLATFORM_COMPANY_ID;
        } else {
            process.env.PLATFORM_COMPANY_ID = previousPlatformId;
        }
    });
    const { db, state } = makeEscrowDb({
        status: "DISPUTED",
        escrowAmount: "75.00",
        releaseAt: new Date("2026-12-10T12:00:00.000Z"),
    });

    await resolveAdminDispute({
        disputeId: "dispute-1",
        actorId: "admin-user",
        resolution: "SELLER_RELEASE",
        reason: "The buyer confirmed the goods were as described",
        db,
    });

    assert.equal(state.order.status, "COMPLETED");
    assert.equal(state.platformWallet.lockedBalanceMinor, 0n);
    assert.equal(state.platformWallet.balanceMinor, 750n);
    assert.equal(
        state.companyWallets.get("seller-company").balanceMinor,
        6_750n
    );
    assert.equal(state.transactions.length, 3);
});

test("SITE_ADMIN dispute resolution refunds escrow to the buyer atomically", async (t) => {
    const previousPlatformId = process.env.PLATFORM_COMPANY_ID;
    process.env.PLATFORM_COMPANY_ID = PLATFORM_COMPANY_ID;
    t.after(() => {
        if (previousPlatformId === undefined) {
            delete process.env.PLATFORM_COMPANY_ID;
        } else {
            process.env.PLATFORM_COMPANY_ID = previousPlatformId;
        }
    });
    const { db, state } = makeEscrowDb({
        status: "DISPUTED",
        escrowAmount: "75.00",
        releaseAt: new Date("2026-12-10T12:00:00.000Z"),
    });

    await resolveAdminDispute({
        disputeId: "dispute-1",
        actorId: "admin-user",
        resolution: "BUYER_REFUND",
        reason: "The goods did not match the listing",
        db,
    });

    assert.equal(state.dispute.status, "RESOLVED");
    assert.equal(state.dispute.resolution, "BUYER_REFUND");
    assert.equal(state.order.status, "REFUNDED");
    assert.equal(state.order.escrowAmount, 0);
    assert.equal(state.platformWallet.lockedBalanceMinor, 0n);
    assert.equal(
        state.companyWallets.get("buyer-company").balanceMinor,
        7_500n
    );
    assert.equal(state.transactions.length, 2);
    assert.equal(state.auditLogs.length, 1);
});

test("SITE_ADMIN routes reject regular and inactive accounts", async (t) => {
    process.env.ACCESS_TOKEN_SECRET_KEY = "test-only-admin-access-secret";
    const userDelegate = prisma.user;
    const originalFindUnique = userDelegate.findUnique;
    userDelegate.findUnique = async ({ where }) => ({
        id: where.id,
        status: where.id === "inactive-user" ? "INACTIVE" : "ACTIVE",
        companyId: "company-1",
        roles: [{
            name: where.id === "site-admin-user"
                ? "SITE_ADMIN"
                : "BUYER",
        }],
    });
    t.after(() => {
        userDelegate.findUnique = originalFindUnique;
    });

    const app = express();
    app.use("/api/admin", adminRoutes);
    app.use((req, res) => res.status(404).json({ success: false }));
    app.use((error, req, res, next) => {
        res.status(error.status || 500).json({ success: false });
    });
    const server = app.listen(0);
    t.after(() => new Promise((resolve) => server.close(resolve)));
    await new Promise((resolve) => server.once("listening", resolve));
    const url = `http://127.0.0.1:${server.address().port}/api/admin/not-a-route`;

    const tokenFor = (userId) => jwt.sign(
        { userId },
        process.env.ACCESS_TOKEN_SECRET_KEY
    );
    const request = (userId) => fetch(url, {
        headers: { Authorization: `Bearer ${tokenFor(userId)}` },
    });

    assert.equal((await request("buyer-user")).status, 403);
    assert.equal((await request("inactive-user")).status, 401);
    assert.equal((await request("site-admin-user")).status, 404);
});

test("Public GET /api/auctions and GET /api/auctions/:auctionId succeed without auth", async (t) => {
    const auctionId = "11111111-1111-4111-8111-111111111111";
    const sampleAuction = {
        id: auctionId,
        listingId: "22222222-2222-4222-8222-222222222222",
        status: "ACTIVE",
        startingPrice: "10000",
        minimumBidIncrement: "1000",
        depositAmount: "750",
        startsAt: new Date(Date.now() - 60_000),
        endsAt: new Date(Date.now() + 3_600_000),
        listing: {
            id: "22222222-2222-4222-8222-222222222222",
            title: "Test Public Auction",
            description: "Sample published auction material.",
            price: "10000",
            totalQuantity: "500",
            unit: "kg",
            condition: "SCRAP",
            city: "Cairo",
            governorate: "Cairo",
            companyId: "seller-company",
            createdById: "seller-user",
            category: { id: "cat-1", name: "Metals" },
            company: { id: "seller-company", name: "BIKIA Seller" },
            media: [],
        },
        bids: [{ amount: "12000", createdAt: new Date() }],
        deposits: [{ id: "dep-1" }],
        _count: { bids: 1, deposits: 1 },
    };

    const auctionDelegate = prisma.auction;
    const bidDelegate = prisma.bid;
    const depositDelegate = prisma.auctionDeposit;
    const originals = {
        findMany: auctionDelegate.findMany,
        count: auctionDelegate.count,
        findFirst: auctionDelegate.findFirst,
        bidFindFirst: bidDelegate.findFirst,
        depositCount: depositDelegate.count,
    };

    auctionDelegate.findMany = async () => [sampleAuction];
    auctionDelegate.count = async () => 1;
    auctionDelegate.findFirst = async () => sampleAuction;
    bidDelegate.findFirst = async () => ({ amount: "12000", createdAt: new Date() });
    depositDelegate.count = async () => 1;

    t.after(() => {
        auctionDelegate.findMany = originals.findMany;
        auctionDelegate.count = originals.count;
        auctionDelegate.findFirst = originals.findFirst;
        bidDelegate.findFirst = originals.bidFindFirst;
        depositDelegate.count = originals.depositCount;
    });

    const app = express();
    app.use("/api/auctions", auctionRoutes);
    app.use((error, req, res, next) => {
        res.status(error.status || 500).json({ success: false, message: error.message });
    });
    const server = app.listen(0);
    t.after(() => new Promise((resolve) => server.close(resolve)));
    await new Promise((resolve) => server.once("listening", resolve));
    const base = `http://127.0.0.1:${server.address().port}/api/auctions`;

    const listRes = await fetch(base);
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    assert.equal(listBody.success, true);
    assert.equal(listBody.data.items.length, 1);
    assert.equal(listBody.data.items[0].highestBid.amount, "12000");

    const detailRes = await fetch(`${base}/${auctionId}`);
    assert.equal(detailRes.status, 200);
    const detailBody = await detailRes.json();
    assert.equal(detailBody.success, true);
    assert.equal(detailBody.data.ownDeposit, null);
    assert.equal(detailBody.data.participantCount, 1);
});
