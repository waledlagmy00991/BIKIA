import assert from "node:assert/strict";
import { test } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../src/config/db.js";
import {
    calculateBidIncrement,
    calculateDeposit,
    createAuctionService,
} from "../src/features/auction/auction.service.js";
import { auctionDataSchema } from "../src/features/auction/auction.validator.js";
import {
    getParticipationExtendedStart,
    getAuctionDetails,
    listAuctions,
    listCompanyAuctions,
    decideAuctionWinnerOffer,
    payAuctionWinner,
    placeBid,
    processAuctionDeadlines,
    handlePaymentDeadline,
    releaseMatureEscrows,
} from "../src/features/auction/auction.lifecycle.service.js";
import { getPlatformWallet } from "../src/features/auction/platform.company.service.js";
import { changeLockedBalance } from "../src/features/auction/wallet.ledger.service.js";
import adminRoutes from "../src/features/admin/admin.routes.js";
import auctionRoutes from "../src/features/auction/auction.routes.js";
import { resolveAdminDispute } from "../src/features/admin/site.admin.service.js";

const PLATFORM_COMPANY_ID = "b1c2d3e4-0123-4567-89ab-cdef01234567";

test("locked-balance ledger replay does not apply the balance change twice", async () => {
    let updateCount = 0;
    let createCount = 0;
    const wallet = { id: "platform-wallet", lockedBalance: "90.00" };
    const tx = {
        wallet: {
            async findUnique() {
                return wallet;
            },
            async updateMany() {
                updateCount++;
                return { count: 1 };
            },
            async update() {
                updateCount++;
                return wallet;
            },
        },
        walletTransaction: {
            async findUnique({ where }) {
                assert.equal(where.idempotencyKey, "auction-deposit:deposit-1:release");
                return {
                    walletId: wallet.id,
                    type: "DEPOSIT_RELEASE",
                    amount: "10.00",
                };
            },
            async create() {
                createCount++;
            },
        },
    };

    const result = await changeLockedBalance(tx, {
        walletId: wallet.id,
        amount: "10.00",
        direction: "DECREASE",
        type: "DEPOSIT_RELEASE",
        idempotencyKey: "auction-deposit:deposit-1:release",
    });

    assert.equal(result, wallet);
    assert.equal(updateCount, 0);
    assert.equal(createCount, 0);
});

const minorUnits = (value) => {
    const [whole, fraction = ""] = String(value).split(".");
    return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
};

const formatMinorUnits = (value) =>
    `${value / 100n}.${String(value % 100n).padStart(2, "0")}`;

const makeBidDb = ({
    now,
    existingDeposit = true,
    existingBids = [],
    listingStatus = "PUBLISHED",
    paidDepositCompanyIds,
} = {}) => {
    const depositCompanyIds = paidDepositCompanyIds ??
        (existingDeposit ? ["buyer-company"] : []);
    const state = {
        bids: [...existingBids],
        transactionIsolationLevel: null,
        auction: {
            id: "auction-1",
            status: "ACTIVE",
            startsAt: new Date(now.getTime() - 60_000),
            endsAt: new Date(now.getTime() + 2 * 60_000),
            startingPrice: 5_000,
            minimumBidIncrement: 100,
            listing: { companyId: "seller-company", status: listingStatus },
            deposits: depositCompanyIds.map((companyId) => ({
                companyId,
                status: "PAID",
            })),
        },
    };

    let lockTail = Promise.resolve();
    const db = {
        async $queryRaw() {},
        async $transaction(callback, options) {
            state.transactionIsolationLevel = options?.isolationLevel ?? null;
            let releaseLock;
            const tx = {
                ...db,
                async $queryRaw() {
                    let release;
                    const previousLock = lockTail;
                    lockTail = new Promise((resolve) => {
                        release = resolve;
                    });
                    await previousLock;
                    releaseLock = release;
                },
            };
            try {
                return await callback(tx);
            } finally {
                releaseLock?.();
            }
        },
        company: {
            async findUnique({ where }) {
                return { id: where.id, isPlatformAccount: false };
            },
        },
        user: {
            async findUnique({ where }) {
                const companyId = {
                    "buyer-user": "buyer-company",
                    "same-company-user": "buyer-company",
                    "other-user": "other-company",
                }[where.id] ?? "buyer-company";
                return {
                    id: where.id,
                    companyId,
                    status: "ACTIVE",
                    roles: [{ name: "BUYER" }],
                    company: {
                        id: companyId,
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
                return [...state.bids].sort(
                    (left, right) => Number(right.amount) - Number(left.amount)
                )[0] || null;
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
        conversation: {
            async findUnique() {
                return null;
            },
        },
        chatMessage: {
            async deleteMany() {
                return { count: 0 };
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

const makeSellerDecisionDb = ({
    status = "ENDED",
    decisionStatus = "PENDING",
    companyId = "seller-company",
    roles = ["OWNER"],
    bids = [
        { id: "winner-bid", userId: "winner-user", companyId: "winner-company", amount: 7_000 },
        { id: "second-bid", userId: "second-user", companyId: "second-company", amount: 6_000 },
    ],
    deposits = [],
    sellerDecision = { status: decisionStatus, submittedAt: "2026-11-30T12:00:00.000Z" },
} = {}) => {
    const state = {
        bids: [...bids],
        notifications: [],
        orders: [],
        walletTransactions: [],
        transactionIsolationLevel: null,
        auction: {
            id: "auction-1",
            status,
            listingId: "listing-1",
            listing: {
                id: "listing-1",
                companyId: "seller-company",
                status: "PUBLISHED",
                totalQuantity: 1,
            },
            winnerBidId: status === "ACTIVE" ? null : "winner-bid",
            offeredToBidId: null,
            winnerPaymentDeadline: null,
            secondBidderPaymentDeadline: null,
            reservePrice: null,
            sellerDecision: status === "ACTIVE" ? null : sellerDecision,
            endsAt: new Date("2026-11-30T11:59:00.000Z"),
            deposits: [...deposits],
        },
    };

    const wallets = new Map([
        [PLATFORM_COMPANY_ID, {
            id: "platform-wallet",
            companyId: PLATFORM_COMPANY_ID,
            balanceMinor: 0n,
            lockedBalanceMinor: 0n,
        }],
        ["winner-company", {
            id: "winner-wallet",
            companyId: "winner-company",
            balanceMinor: minorUnits(100_000),
            lockedBalanceMinor: 0n,
        }],
        ["second-company", {
            id: "second-wallet",
            companyId: "second-company",
            balanceMinor: minorUnits(100_000),
            lockedBalanceMinor: 0n,
        }],
    ]);
    const toPrismaWallet = (wallet) => wallet && ({
        id: wallet.id,
        companyId: wallet.companyId,
        balance: formatMinorUnits(wallet.balanceMinor),
        lockedBalance: formatMinorUnits(wallet.lockedBalanceMinor),
    });
    const walletRecord = (where) => {
        if (where.id) return [...wallets.values()].find((wallet) => wallet.id === where.id) ?? null;
        return wallets.get(where.companyId) ?? null;
    };

    let lockTail = Promise.resolve();
    const db = {
        async $transaction(callback, options) {
            state.transactionIsolationLevel = options?.isolationLevel ?? null;
            let releaseLock;
            const tx = {
                ...db,
                async $queryRaw() {
                    let release;
                    const previousLock = lockTail;
                    lockTail = new Promise((resolve) => {
                        release = resolve;
                    });
                    await previousLock;
                    releaseLock = release;
                },
            };
            try {
                return await callback(tx);
            } finally {
                releaseLock?.();
            }
        },
        company: {
            async findUnique({ where }) {
                if (where.id === PLATFORM_COMPANY_ID) {
                    return {
                        id: PLATFORM_COMPANY_ID,
                        isPlatformAccount: true,
                        wallet: toPrismaWallet(wallets.get(PLATFORM_COMPANY_ID)),
                        users: [],
                    };
                }
                return { id: where.id, isPlatformAccount: false };
            },
        },
        user: {
            async findUnique({ where }) {
                const userCompanyId = {
                    "seller-user": "seller-company",
                    "winner-user": "winner-company",
                    "second-user": "second-company",
                }[where.id] ?? companyId;
                return {
                    id: where.id,
                    companyId: userCompanyId,
                    status: "ACTIVE",
                    roles: (userCompanyId === "seller-company" ? roles : ["BUYER"]).map((name) => ({ name })),
                    company: {
                        id: userCompanyId,
                        verificationStatus: "VERIFIED",
                        isPlatformAccount: false,
                    },
                };
            },
            async findMany({ where }) {
                if (where.id?.in) {
                    return where.id.in.map((id) => ({ id }));
                }
                return where.companyId === "seller-company" ? [{ id: "seller-user" }] : [];
            },
        },
        userNotification: {
            async createMany({ data }) {
                state.notifications.push(...data);
                return { count: data.length };
            },
        },
        auction: {
            async findMany() {
                return state.auction.status === "ACTIVE" ? [{ id: state.auction.id, status: "ACTIVE" }] : [];
            },
            async findUnique() {
                return state.auction;
            },
            async update({ data }) {
                Object.assign(state.auction, data);
                return state.auction;
            },
        },
        bid: {
            async findUnique({ where }) {
                return state.bids.find((bid) => bid.id === where.id) ?? null;
            },
            async findFirst() {
                return [...state.bids].sort((a, b) => Number(b.amount) - Number(a.amount))[0] ?? null;
            },
            async findMany() {
                return [...state.bids].sort((a, b) => Number(b.amount) - Number(a.amount));
            },
        },
        auctionDeposit: {
            async findUnique() {
                return null;
            },
            async findFirst({ where }) {
                return state.auction.deposits.find((deposit) =>
                    deposit.companyId === where.companyId &&
                    (!where.status?.in || where.status.in.includes(deposit.status))
                ) ?? null;
            },
            async count() {
                return 0;
            },
            async findMany() {
                return state.auction.deposits;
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
                wallets.set(data.companyId, wallet);
                return toPrismaWallet(wallet);
            },
            async updateMany({ where, data }) {
                const wallet = walletRecord(where);
                if (where.balance?.gte !== undefined) {
                    if (!wallet || wallet.balanceMinor < minorUnits(where.balance.gte)) return { count: 0 };
                    wallet.balanceMinor -= minorUnits(data.balance.decrement);
                } else if (where.lockedBalance?.gte !== undefined) {
                    if (!wallet || wallet.lockedBalanceMinor < minorUnits(where.lockedBalance.gte)) return { count: 0 };
                    wallet.lockedBalanceMinor -= minorUnits(data.lockedBalance.decrement);
                }
                return { count: 1 };
            },
            async update({ where, data }) {
                const wallet = walletRecord(where);
                if (data.balance?.increment !== undefined) wallet.balanceMinor += minorUnits(data.balance.increment);
                if (data.lockedBalance?.increment !== undefined) {
                    wallet.lockedBalanceMinor += minorUnits(data.lockedBalance.increment);
                }
                if (data.lockedBalance?.decrement !== undefined) {
                    wallet.lockedBalanceMinor -= minorUnits(data.lockedBalance.decrement);
                }
                return toPrismaWallet(wallet);
            },
        },
        walletTransaction: {
            async create({ data }) {
                state.walletTransactions.push(data);
                return data;
            },
        },
        order: {
            async findUnique({ where }) {
                return state.orders.find((order) =>
                    order.id === where.id || order.auctionId === where.auctionId
                ) ?? null;
            },
            async create({ data }) {
                const order = { id: `order-${state.orders.length + 1}`, ...data };
                state.orders.push(order);
                return order;
            },
            async update({ where, data }) {
                const order = state.orders.find((item) => item.id === where.id);
                if (order) Object.assign(order, data);
                return order ?? null;
            },
            async updateMany({ where, data }) {
                let count = 0;
                for (const order of state.orders) {
                    if (order.auctionId === where.auctionId && order.status === where.status) {
                        Object.assign(order, data);
                        count += 1;
                    }
                }
                return { count };
            },
            async upsert({ where, create, update }) {
                const existing = state.orders.find((order) => order.auctionId === where.auctionId);
                if (existing) {
                    Object.assign(existing, update);
                    return existing;
                }
                const order = { id: `order-${state.orders.length + 1}`, ...create };
                state.orders.push(order);
                return order;
            },
        },
        listing: {
            async update({ data }) {
                Object.assign(state.auction.listing, data);
                return state.auction.listing;
            },
        },
    };

    return { db, state, wallets };
};

test("auction deposit calculations scale with starting price", () => {
    assert.equal(calculateDeposit(1).toString(), "10");
    assert.equal(calculateDeposit(1_000).toString(), "80");
    assert.equal(calculateDeposit(10_000).toString(), "750");
});

test("minimum bid increment tiers follow starting-price boundaries", () => {
    const cases = [
        [5_000, 100],
        [9_999, 100],
        [10_000, 1_000],
        [50_000, 1_000],
        [99_999, 1_000],
        [100_000, 10_000],
        [500_000, 10_000],
        [999_999, 10_000],
        [1_000_000, 100_000],
        [10_000_000, 1_000_000],
    ];
    for (const [price, expected] of cases) {
        assert.equal(calculateBidIncrement(price), expected, `starting price ${price}`);
    }
});

test("the second participant gets one exact 24-hour extension in the final day", () => {
    const startsAt = new Date("2026-12-10T12:00:00.000Z");
    const auction = { status: "SCHEDULED", startsAt };
    const duringLastDay = new Date("2026-12-09T13:00:00.000Z");
    const expected = new Date("2026-12-11T12:00:00.000Z");

    assert.equal(getParticipationExtendedStart(auction, 1, duringLastDay), null);
    assert.equal(
        getParticipationExtendedStart(auction, 2, duringLastDay).getTime(),
        expected.getTime()
    );
    assert.equal(getParticipationExtendedStart(auction, 3, duringLastDay), null);
    assert.equal(
        getParticipationExtendedStart(
            auction,
            2,
            new Date("2026-12-09T11:59:59.999Z")
        ),
        null
    );
});

test("auction creation requires a supported duration and calculates its own bid increment", async () => {
    const auctionData = auctionDataSchema.parse({
        startingPrice: 50_000,
        durationDays: 3,
    });
    assert.equal("minimumBidIncrement" in auctionData, false);
    for (const durationDays of [1, 2, 3, 5, 7, 14]) {
        assert.equal(
            auctionDataSchema.safeParse({ startingPrice: 50_000, durationDays }).success,
            true
        );
    }
    for (const invalidData of [
        { startingPrice: 50_000 },
        { startingPrice: 50_000, durationDays: 0 },
        { startingPrice: 50_000, durationDays: 1.5 },
        { startingPrice: 50_000, durationDays: 15 },
        { startingPrice: 50_000, durationDays: 3, minimumBidIncrement: 1 },
        { startingPrice: 50_000, durationDays: 3, endsAt: "2026-12-10T12:00:00.000Z" },
    ]) {
        assert.equal(auctionDataSchema.safeParse(invalidData).success, false);
    }

    let createdAuction;
    const listing = {
        companyId: "seller-company",
        createdById: "seller-user",
        publishedAt: null,
        createdAt: new Date("2026-11-30T12:00:00.000Z"),
        status: "PENDING_AI_REVIEW",
        salesMethod: "AUCTION",
        type: "FIXED",
        auction: null,
    };
    const tx = {
        company: {
            async findUnique() {
                return { id: "seller-company", isPlatformAccount: false };
            },
        },
        listing: {
            async findUnique() {
                return listing;
            },
        },
        auction: {
            async create({ data }) {
                createdAuction = data;
                return data;
            },
        },
    };

    const create = (data) => createAuctionService({
        auctionData: data,
        listingId: "listing-1",
        userId: "seller-user",
        companyId: "seller-company",
        roles: ["OWNER"],
        tx,
    });

    for (const durationDays of [1, 2, 5, 14]) {
        await create({ ...auctionData, durationDays });
        assert.equal(createdAuction.minimumBidIncrement.toString(), "1000");
        assert.equal(createdAuction.durationDays, durationDays);
        assert.equal(createdAuction.startedAt, null);
        assert.equal(createdAuction.endsAt, null);
        assert.equal(createdAuction.originalEndsAt, null);
        assert.equal(createdAuction.startsAt, null);
    }
    await create({ ...auctionData, minimumBidIncrement: 1 });
    assert.equal(createdAuction.minimumBidIncrement.toString(), "1000");

    listing.status = "PUBLISHED";
    listing.publishedAt = new Date("2026-11-30T12:00:00.000Z");
    await create(auctionData);
    assert.equal(
        createdAuction.startsAt.toISOString(),
        "2026-12-05T12:00:00.000Z"
    );
});

test("company auction lists include private listings while public lists remain published-only", async () => {
    let publicWhere;
    let companyWhere;
    let activeQueries = 0;
    const db = {
        auction: {
            async findMany({ where }) {
                activeQueries += 1;
                if (where.listing.companyId) companyWhere = where;
                else publicWhere = where;
                await Promise.resolve();
                activeQueries -= 1;
                return [];
            },
            async count() {
                assert.equal(activeQueries, 0, "auction queries should not use concurrent pool connections");
                return 0;
            },
        },
    };

    await listAuctions({ db });
    await listCompanyAuctions({ companyId: "seller-company", db });

    assert.deepEqual(publicWhere, { listing: { status: "PUBLISHED" } });
    assert.deepEqual(companyWhere, { listing: { companyId: "seller-company" } });
    await assert.rejects(listCompanyAuctions({ db }), { status: 403 });
});

test("public auction lists omit reserve, seller-decision, and internal company data", async () => {
    let include;
    const db = {
        auction: {
            async findMany(options) {
                include = options.include;
                return [{
                    id: "auction-1",
                    reservePrice: "9000",
                    sellerDecision: { status: "PENDING" },
                    winnerBidId: "private-bid",
                    listing: {
                        id: "listing-1",
                        companyId: "seller-company",
                        createdById: "seller-user",
                        company: { id: "seller-company", name: "Seller Company" },
                    },
                    bids: [],
                    deposits: [],
                    _count: { bids: 0, deposits: 0 },
                }];
            },
            async count() {
                return 1;
            },
        },
    };

    const result = await listAuctions({ db });
    const [auction] = result.items;
    assert.equal("reservePrice" in auction, false);
    assert.equal("sellerDecision" in auction, false);
    assert.equal("winnerBidId" in auction, false);
    assert.equal("companyId" in auction.listing, false);
    assert.equal("createdById" in auction.listing, false);
    assert.deepEqual(auction.listing.company, { name: "Seller Company" });
    assert.equal(include.listing.select.company.select.id, undefined);
});

test("private auction details are visible only to the listing company", async () => {
    let highestBid = null;
    const auction = {
        id: "auction-1",
        listing: {
            status: "PENDING_AI_REVIEW",
            companyId: "seller-company",
            media: [
                { id: "image-1", url: "https://media.example/image-1.jpg", type: "IMAGE", displayOrder: 0 },
                { id: "video-1", url: "https://media.example/video-1.mp4", type: "VIDEO", displayOrder: 1 },
            ],
        },
        winnerBidId: null,
        offeredToBidId: null,
    };
    const db = {
        auction: {
            async findFirst() {
                return auction;
            },
        },
        bid: {
            async findFirst() {
                return highestBid;
            },
        },
        auctionDeposit: {
            async findUnique() {
                return null;
            },
            async count() {
                return 0;
            },
        },
    };

    const ownAuction = await getAuctionDetails({
        auctionId: auction.id,
        companyId: "seller-company",
        db,
    });
    assert.equal(ownAuction.listing.status, "PENDING_AI_REVIEW");
    assert.equal(ownAuction.listing.media.length, 2);
    assert.equal(ownAuction.listing.media[0].type, "IMAGE");
    assert.equal(ownAuction.listing.media[1].type, "VIDEO");
    assert.equal(ownAuction.viewerMustWaitForOtherCompany, false);

    highestBid = { amount: "5100", companyId: "seller-company" };
    const sameCompanyAuction = await getAuctionDetails({
        auctionId: auction.id,
        companyId: "seller-company",
        db,
    });
    assert.equal(sameCompanyAuction.viewerMustWaitForOtherCompany, true);
    assert.equal("companyId" in sameCompanyAuction.highestBid, false);

    auction.listing.media = [];
    const emptyMediaAuction = await getAuctionDetails({
        auctionId: auction.id,
        companyId: "seller-company",
        db,
    });
    assert.deepEqual(emptyMediaAuction.listing.media, []);

    await assert.rejects(
        getAuctionDetails({ auctionId: auction.id, companyId: "another-company", db }),
        { status: 404 }
    );
    await assert.rejects(getAuctionDetails({ auctionId: auction.id, db }), { status: 404 });
});

test("public auction details hide seller decisions, reserve prices, and bidder identities", async () => {
    const winnerBid = {
        id: "winner-bid",
        userId: "winner-user",
        companyId: "winner-company",
        amount: 7_000,
        createdAt: new Date("2026-11-30T11:00:00.000Z"),
        user: { name: "Winner User" },
        company: { name: "Winner Company" },
    };
    const auction = {
        id: "auction-1",
        status: "ENDED",
        reservePrice: 6_000,
        sellerDecision: { status: "PENDING", winnerBidId: "winner-bid" },
        winnerBidId: "winner-bid",
        offeredToBidId: null,
        winnerPaymentDeadline: null,
        secondBidderPaymentDeadline: null,
        listing: {
            status: "PUBLISHED",
            companyId: "seller-company",
            createdById: "seller-user",
            company: { id: "seller-company", name: "Seller Company" },
            media: [],
        },
    };
    const db = {
        auction: {
            async findFirst() {
                return auction;
            },
        },
        bid: {
            async findFirst() {
                return winnerBid;
            },
            async findUnique({ where }) {
                return where.id === winnerBid.id ? winnerBid : null;
            },
        },
        auctionDeposit: {
            async findUnique() {
                return null;
            },
            async count() {
                return 0;
            },
        },
    };

    const publicDetails = await getAuctionDetails({ auctionId: auction.id, db });
    assert.equal("reservePrice" in publicDetails, false);
    assert.equal("winnerBidId" in publicDetails, false);
    assert.equal(publicDetails.winnerBid, null);
    assert.equal(publicDetails.sellerDecision, null);
    assert.equal(publicDetails.sellerReviewPending, true);
    assert.equal("companyId" in publicDetails.listing, false);
    assert.equal("createdById" in publicDetails.listing, false);

    const sellerDetails = await getAuctionDetails({
        auctionId: auction.id,
        companyId: "seller-company",
        roles: ["OWNER"],
        db,
    });
    assert.equal(sellerDetails.viewerCanDecideSeller, true);
    assert.equal(sellerDetails.winnerBid.companyId, "winner-company");
    assert.equal(sellerDetails.winnerBid.company.name, "Winner Company");
    assert.equal(sellerDetails.sellerDecision.status, "PENDING");
    assert.equal("reservePrice" in sellerDetails, false);

    const winnerDetails = await getAuctionDetails({
        auctionId: auction.id,
        companyId: "winner-company",
        db,
    });
    assert.equal(winnerDetails.viewerCanDecideSeller, false);
    assert.equal(winnerDetails.winnerBid.userId, "winner-user");
    assert.equal(winnerDetails.sellerDecision.status, "PENDING");
});

test("a bid is rejected while the associated listing is awaiting review", async () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    const { db, state } = makeBidDb({ now, listingStatus: "PENDING_AI_REVIEW" });

    await assert.rejects(
        placeBid({
            auctionId: "auction-1",
            amount: 5_100,
            userId: "buyer-user",
            companyId: "buyer-company",
            db,
            now,
        }),
        { status: 409 }
    );
    assert.equal(state.bids.length, 0);
});

test("a paid participant's bid near the end adds 30 minutes to the auction deadline", async () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    const { db, state } = makeBidDb({ now });
    const originalEnd = state.auction.endsAt.getTime();

    const result = await placeBid({
        auctionId: "auction-1",
        amount: 5_100,
        userId: "buyer-user",
        companyId: "buyer-company",
        db,
        now,
    });

    assert.equal(result.bid.amount.toString(), "5100");
    assert.equal(result.minimumNextBid, "5200.00");
    assert.equal(state.bids.length, 1);
    assert.equal(result.endsAt.getTime(), originalEnd + 30 * 60_000);
    assert.equal(state.auction.endsAt.getTime(), originalEnd + 30 * 60_000);
});

test("anti-sniping activates at exactly ten minutes remaining and not before", async () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    for (const remainingTime of [10 * 60_000, 10 * 60_000 + 1]) {
        const { db, state } = makeBidDb({ now });
        state.auction.endsAt = new Date(now.getTime() + remainingTime);
        const originalEnd = state.auction.endsAt.getTime();

        const result = await placeBid({
            auctionId: "auction-1",
            amount: 5_100,
            userId: "buyer-user",
            companyId: "buyer-company",
            db,
            now,
        });

        const expectedEnd = remainingTime <= 10 * 60_000
            ? originalEnd + 30 * 60_000
            : originalEnd;
        assert.equal(result.endsAt.getTime(), expectedEnd);
        assert.equal(state.auction.endsAt.getTime(), expectedEnd);
    }
});

test("bidding turns alternate by company and rejected bids do not change the turn", async () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    const { db, state } = makeBidDb({
        now,
        paidDepositCompanyIds: ["buyer-company", "other-company"],
    });
    const bid = (userId, companyId, amount) => placeBid({
        auctionId: "auction-1",
        amount,
        userId,
        companyId,
        db,
        now,
    });

    await bid("buyer-user", "buyer-company", 5_100);
    await assert.rejects(
        bid("buyer-user", "buyer-company", 5_200),
        { status: 409, message: /Another company must place a bid/ }
    );
    await assert.rejects(
        bid("same-company-user", "buyer-company", 5_000),
        { status: 409, message: /Another company must place a bid/ }
    );
    await assert.rejects(
        bid("other-user", "other-company", 5_150),
        { status: 400 }
    );
    await assert.rejects(
        bid("buyer-user", "buyer-company", 5_200),
        { status: 409, message: /Another company must place a bid/ }
    );
    assert.equal(state.bids.length, 1);
    assert.equal(state.bids[0].companyId, "buyer-company");
    assert.equal(Number(state.bids[0].amount), 5_100);

    await bid("other-user", "other-company", 5_200);
    await bid("buyer-user", "buyer-company", 5_300);
    await assert.rejects(
        bid("same-company-user", "buyer-company", 5_400),
        { status: 409, message: /Another company must place a bid/ }
    );
    await bid("other-user", "other-company", 5_400);

    assert.equal(state.bids.length, 4);
    assert.equal(Number(state.bids.at(-1).amount), 5_400);
    assert.equal(state.bids.at(-1).companyId, "other-company");
});

test("concurrent bid requests cannot both use the same company's turn", async () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    const { db, state } = makeBidDb({ now });
    const submit = () => placeBid({
        auctionId: "auction-1",
        amount: 5_100,
        userId: "buyer-user",
        companyId: "buyer-company",
        db,
        now,
    });

    const results = await Promise.allSettled([submit(), submit()]);
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(results.filter((result) => result.status === "rejected").length, 1);
    assert.equal(results.find((result) => result.status === "rejected").reason.status, 409);
    assert.equal(state.bids.length, 1);
});

test("concurrent companies cannot submit equal or too-close bids", async () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    for (const amounts of [[5_100, 5_100], [5_100, 5_150]]) {
        const { db, state } = makeBidDb({
            now,
            paidDepositCompanyIds: ["buyer-company", "other-company"],
        });
        const requests = [
            placeBid({
                auctionId: "auction-1",
                amount: amounts[0],
                userId: "buyer-user",
                companyId: "buyer-company",
                db,
                now,
            }),
            placeBid({
                auctionId: "auction-1",
                amount: amounts[1],
                userId: "other-user",
                companyId: "other-company",
                db,
                now,
            }),
        ];

        const results = await Promise.allSettled(requests);
        assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
        assert.equal(results.filter((result) => result.status === "rejected").length, 1);
        assert.equal(state.bids.length, 1);
        assert.equal(Number(state.bids[0].amount), 5_100);
        assert.equal(state.transactionIsolationLevel, "ReadCommitted");
    }
});

test("bids that do not increase by the auction increment step are rejected", async () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    const { db, state } = makeBidDb({ now });

    await assert.rejects(
        placeBid({
            auctionId: "auction-1",
            amount: 5_150,
            userId: "buyer-user",
            companyId: "buyer-company",
            db,
            now,
        }),
        { status: 400 }
    );
    assert.equal(state.bids.length, 0);
});

test("a bid below the required minimum is rejected without creating a bid", async () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    const { db, state } = makeBidDb({ now });

    await assert.rejects(
        placeBid({
            auctionId: "auction-1",
            amount: 5_099,
            userId: "buyer-user",
            companyId: "buyer-company",
            db,
            now,
        }),
        { status: 400 }
    );
    assert.equal(state.bids.length, 0);
});

test("bids at and above the minimum based on the existing highest bid are accepted", async () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    for (const amount of [5_200, 5_300]) {
        const { db, state } = makeBidDb({
            now,
            existingBids: [{ id: "prior-bid", amount: 5_100 }],
        });
        const result = await placeBid({
            auctionId: "auction-1",
            amount,
            userId: "buyer-user",
            companyId: "buyer-company",
            db,
            now,
        });
        assert.equal(result.bid.amount.toString(), String(amount));
        assert.equal(state.bids.length, 2);
    }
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
            startedAt: null,
            durationDays: 3,
            endsAt: null,
            originalEndsAt: null,
            listing: { status: "PUBLISHED" },
            deposits: [
                { companyId: "company-1", status: "PAID" },
                { companyId: "company-2", status: "PAID" },
            ],
        }],
        ["insufficient", {
            id: "insufficient",
            status: "SCHEDULED",
            startsAt: new Date(now.getTime() - 1_000),
            startedAt: null,
            durationDays: 3,
            endsAt: null,
            originalEndsAt: null,
            cancellationReason: null,
            listing: { status: "PUBLISHED" },
            deposits: [],
        }],
        ["active", {
            id: "active",
            status: "ACTIVE",
            startsAt: new Date(now.getTime() - 60_000),
            endsAt: new Date(now.getTime() + 1_000),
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
                return [...auctions.values()].map(({ id, status }) => ({ id, status }));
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
    assert.equal(auctions.get("scheduled").startedAt.getTime(), now.getTime());
    assert.equal(
        auctions.get("scheduled").endsAt.getTime(),
        now.getTime() + 3 * 24 * 60 * 60 * 1000
    );
    assert.equal(
        auctions.get("scheduled").originalEndsAt.getTime(),
        auctions.get("scheduled").endsAt.getTime()
    );
    assert.equal(auctions.get("insufficient").status, "CANCELLED");
    assert.equal(auctions.get("insufficient").cancellationReason, "INSUFFICIENT_PARTICIPANTS");
    assert.equal(auctions.get("active").status, "ACTIVE");

    const scheduledEnd = auctions.get("scheduled").endsAt;
    const activeEnd = auctions.get("active").endsAt;
    assert.equal(
        await processAuctionDeadlines({
            db,
            now: new Date(activeEnd.getTime() - 1),
        }),
        0
    );
    assert.equal(auctions.get("scheduled").status, "ACTIVE");
    assert.equal(auctions.get("active").status, "ACTIVE");
    assert.equal(
        await processAuctionDeadlines({ db, now: activeEnd }),
        1
    );
    assert.equal(auctions.get("active").status, "NO_SALE");
    assert.ok(scheduledEnd > activeEnd);
});

test("ending a qualifying auction starts the winner payment window immediately", async () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    const { db, state } = makeSellerDecisionDb({ status: "ACTIVE" });

    assert.equal(await processAuctionDeadlines({ db, now }), 1);
    assert.equal(state.auction.status, "AWAITING_WINNER_PAYMENT");
    assert.equal(state.auction.winnerBidId, "winner-bid");
    assert.equal(
        state.auction.winnerPaymentDeadline.getTime(),
        now.getTime() + 72 * 60 * 60 * 1000
    );
    assert.equal(state.orders.length, 1);
    assert.equal(state.orders[0].status, "AWAITING_PAYMENT");
    assert.equal(state.orders[0].buyerCompanyId, "winner-company");
    assert.ok(state.notifications.some((item) =>
        item.type === "AUCTION_WINNER_PAYMENT_REQUIRED" &&
        item.message.includes("72 hours")
    ));
    assert.equal(await processAuctionDeadlines({ db, now }), 0);
    assert.equal(state.auction.status, "AWAITING_WINNER_PAYMENT");
});

test("seller approval starts an exact 72-hour payment window", async () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    const { db, state } = makeSellerDecisionDb();

    await decideAuctionWinnerOffer({
        auctionId: "auction-1",
        decision: "approve",
        userId: "seller-user",
        companyId: "seller-company",
        db,
        now,
    });

    assert.equal(state.auction.status, "AWAITING_WINNER_PAYMENT");
    assert.equal(
        state.auction.winnerPaymentDeadline.getTime(),
        now.getTime() + 72 * 60 * 60 * 1000
    );
    assert.equal(state.auction.sellerDecision.status, "APPROVED");
    assert.ok(state.notifications.some((item) =>
        item.type === "AUCTION_WINNER_PAYMENT_REQUIRED" &&
        item.message.includes("72 hours")
    ));
});

test("ending an auction retains the winner deposit and refunds every losing paid deposit", async (t) => {
    const previousPlatformCompanyId = process.env.PLATFORM_COMPANY_ID;
    process.env.PLATFORM_COMPANY_ID = PLATFORM_COMPANY_ID;
    t.after(() => {
        if (previousPlatformCompanyId === undefined) delete process.env.PLATFORM_COMPANY_ID;
        else process.env.PLATFORM_COMPANY_ID = previousPlatformCompanyId;
    });
    const now = new Date("2026-11-30T12:00:00.000Z");
    const deposits = [
        { id: "winner-deposit", userId: "winner-user", companyId: "winner-company", amount: "525.00", status: "PAID" },
        { id: "loser-deposit", userId: "second-user", companyId: "second-company", amount: "525.00", status: "PAID" },
    ];
    const { db, state, wallets } = makeSellerDecisionDb({ status: "ACTIVE", deposits });
    wallets.get(PLATFORM_COMPANY_ID).lockedBalanceMinor = minorUnits("1050.00");

    assert.equal(await processAuctionDeadlines({ db, now }), 1);
    assert.equal(state.auction.status, "AWAITING_WINNER_PAYMENT");
    assert.equal(deposits[0].status, "RETAINED");
    assert.equal(deposits[1].status, "REFUNDED");
    assert.ok(state.notifications.some((item) =>
        item.type === "AUCTION_WINNER_PAYMENT_REQUIRED" &&
        item.userId === "winner-user"
    ));
    assert.ok(state.notifications.some((item) =>
        item.type === "AUCTION_DEPOSIT_REFUNDED" &&
        item.userId === "second-user"
    ));
});

test("payment default forfeits once and splits the deposit 50/50", async (t) => {
    const previousPlatformCompanyId = process.env.PLATFORM_COMPANY_ID;
    process.env.PLATFORM_COMPANY_ID = PLATFORM_COMPANY_ID;
    t.after(() => {
        if (previousPlatformCompanyId === undefined) delete process.env.PLATFORM_COMPANY_ID;
        else process.env.PLATFORM_COMPANY_ID = previousPlatformCompanyId;
    });

    const now = new Date("2026-12-03T12:00:00.000Z");
    const deposits = [
        { id: "winner-deposit", userId: "winner-user", companyId: "winner-company", amount: "525.00", status: "RETAINED" },
        { id: "loser-deposit", userId: "second-user", companyId: "second-company", amount: "525.00", status: "PAID" },
    ];
    const { db, state, wallets } = makeSellerDecisionDb({
        status: "AWAITING_WINNER_PAYMENT",
        deposits,
    });
    state.auction.winnerPaymentDeadline = new Date(now.getTime() - 1_000);
    wallets.get(PLATFORM_COMPANY_ID).lockedBalanceMinor = minorUnits("1050.00");

    await handlePaymentDeadline(db, "auction-1", now);
    await handlePaymentDeadline(db, "auction-1", now);

    assert.equal(state.auction.status, "CANCELLED");
    assert.equal(state.auction.cancellationReason, "WINNER_PAYMENT_DEADLINE_EXPIRED");
    assert.equal(deposits[0].status, "FORFEITED");
    assert.equal(deposits[1].status, "REFUNDED");
    assert.equal(formatMinorUnits(wallets.get("seller-company")?.balanceMinor ?? 0n), "262.50");
    assert.equal(formatMinorUnits(wallets.get(PLATFORM_COMPANY_ID).balanceMinor), "262.50");
    assert.equal(
        state.walletTransactions.filter((tx) => tx.idempotencyKey === "auction-deposit:winner-deposit:seller-compensation").length,
        1
    );
    assert.equal(
        state.walletTransactions.filter((tx) => tx.idempotencyKey === "auction-deposit:winner-deposit:platform-revenue").length,
        1
    );
});

test("the approved auction winner pays from BAME wallet into 14-day escrow", async (t) => {
    const previousPlatformCompanyId = process.env.PLATFORM_COMPANY_ID;
    process.env.PLATFORM_COMPANY_ID = PLATFORM_COMPANY_ID;
    t.after(() => {
        if (previousPlatformCompanyId === undefined) delete process.env.PLATFORM_COMPANY_ID;
        else process.env.PLATFORM_COMPANY_ID = previousPlatformCompanyId;
    });

    const approvedAt = new Date("2026-11-30T12:00:00.000Z");
    const paidAt = new Date(approvedAt.getTime() + 60 * 60_000);
    const { db, state, wallets } = makeSellerDecisionDb();
    await decideAuctionWinnerOffer({
        auctionId: "auction-1",
        decision: "approve",
        userId: "seller-user",
        companyId: "seller-company",
        db,
        now: approvedAt,
    });

    const order = await payAuctionWinner({
        auctionId: "auction-1",
        userId: "winner-user",
        companyId: "winner-company",
        db,
        now: paidAt,
    });

    assert.equal(order.status, "ESCROW");
    assert.equal(order.buyerCompanyId, "winner-company");
    assert.equal(order.escrowReleaseAt.getTime(), paidAt.getTime() + 14 * 24 * 60 * 60_000);
    assert.equal(state.auction.status, "SOLD");
    assert.equal(state.orders.length, 1);
    assert.equal(state.walletTransactions.length, 2);
    assert.equal(state.walletTransactions[0].type, "AUCTION_PAYMENT");
    assert.equal(state.walletTransactions[1].type, "ESCROW_LOCK");
    assert.equal(formatMinorUnits(wallets.get("winner-company").balanceMinor), "93000.00");
    assert.equal(formatMinorUnits(wallets.get(PLATFORM_COMPANY_ID).lockedBalanceMinor), "7000.00");
});

test("auction payment settles the pending order created when bidding ends", async (t) => {
    const previousPlatformCompanyId = process.env.PLATFORM_COMPANY_ID;
    process.env.PLATFORM_COMPANY_ID = PLATFORM_COMPANY_ID;
    t.after(() => {
        if (previousPlatformCompanyId === undefined) delete process.env.PLATFORM_COMPANY_ID;
        else process.env.PLATFORM_COMPANY_ID = previousPlatformCompanyId;
    });

    const paidAt = new Date("2026-12-01T12:00:00.000Z");
    const { db, state, wallets } = makeSellerDecisionDb({
        status: "AWAITING_WINNER_PAYMENT",
    });
    state.auction.winnerPaymentDeadline = new Date(paidAt.getTime() + 60 * 60_000);
    state.orders.push({
        id: "pending-auction-order",
        auctionId: "auction-1",
        listingId: "listing-1",
        winningBidId: "winner-bid",
        buyerCompanyId: "winner-company",
        sellerCompanyId: "seller-company",
        buyerUserId: "winner-user",
        amount: 7_000,
        escrowAmount: 0,
        quantity: 1,
        status: "AWAITING_PAYMENT",
        paidAt: null,
        escrowReleaseAt: null,
    });

    const order = await payAuctionWinner({
        auctionId: "auction-1",
        userId: "winner-user",
        companyId: "winner-company",
        db,
        now: paidAt,
    });

    assert.equal(order.id, "pending-auction-order");
    assert.equal(order.status, "ESCROW");
    assert.equal(order.paidAt, paidAt);
    assert.equal(state.orders.length, 1);
    assert.equal(state.auction.status, "SOLD");
    assert.equal(state.walletTransactions.length, 2);
    assert.equal(formatMinorUnits(wallets.get("winner-company").balanceMinor), "93000.00");
    assert.equal(formatMinorUnits(wallets.get(PLATFORM_COMPANY_ID).lockedBalanceMinor), "7000.00");
});

test("seller rejection offers the next eligible bidder for 24 hours without prematurely releasing deposits", async () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    const deposits = [
        { id: "winner-deposit", companyId: "winner-company", status: "PAID" },
        { id: "second-deposit", companyId: "second-company", status: "PAID" },
    ];
    const { db, state } = makeSellerDecisionDb({ deposits });

    await decideAuctionWinnerOffer({
        auctionId: "auction-1",
        decision: "reject",
        userId: "seller-user",
        companyId: "seller-company",
        db,
        now,
    });

    assert.equal(state.auction.status, "OFFERED_TO_SECOND_BIDDER");
    assert.equal(state.auction.offeredToBidId, "second-bid");
    assert.equal(
        state.auction.secondBidderPaymentDeadline.getTime(),
        now.getTime() + 24 * 60 * 60 * 1000
    );
    assert.equal(state.auction.sellerDecision.status, "REJECTED");
    assert.equal(state.auction.sellerDecision.offeredToBidId, "second-bid");
    assert.deepEqual(state.auction.deposits.map((deposit) => deposit.status), ["PAID", "PAID"]);
    assert.ok(state.notifications.some((item) => item.type === "AUCTION_WINNER_OFFER_REJECTED"));
    assert.ok(state.notifications.some((item) =>
        item.userId === "second-user" && item.type === "AUCTION_WINNER_PAYMENT_REQUIRED"
    ));
});

test("rejecting an offer without another eligible bid closes without sale", async () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    const { db, state } = makeSellerDecisionDb({
        bids: [{ id: "winner-bid", userId: "winner-user", companyId: "winner-company", amount: 7_000 }],
        deposits: [],
    });

    await decideAuctionWinnerOffer({
        auctionId: "auction-1",
        decision: "reject",
        userId: "seller-user",
        companyId: "seller-company",
        db,
        now,
    });

    assert.equal(state.auction.status, "NO_SALE");
    assert.equal(state.auction.cancellationReason, "SELLER_REJECTED_NO_SECOND_BID");
    assert.equal(state.auction.sellerDecision.status, "REJECTED");
    assert.equal(state.auction.offeredToBidId, null);
});

test("seller decisions are company-authorized, role-checked, and serialized", async () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    const unauthorized = makeSellerDecisionDb({ companyId: "other-company" });
    await assert.rejects(
        decideAuctionWinnerOffer({
            auctionId: "auction-1",
            decision: "approve",
            userId: "other-user",
            companyId: "other-company",
            db: unauthorized.db,
            now,
        }),
        { status: 403 }
    );
    assert.equal(unauthorized.state.auction.status, "ENDED");

    const nonAdmin = makeSellerDecisionDb({ roles: ["SELLER"] });
    await assert.rejects(
        decideAuctionWinnerOffer({
            auctionId: "auction-1",
            decision: "approve",
            userId: "seller-user",
            companyId: "seller-company",
            db: nonAdmin.db,
            now,
        }),
        { status: 403 }
    );
    assert.equal(nonAdmin.state.auction.status, "ENDED");

    const concurrent = makeSellerDecisionDb();
    const requests = ["approve", "reject"].map((decision) =>
        decideAuctionWinnerOffer({
            auctionId: "auction-1",
            decision,
            userId: "seller-user",
            companyId: "seller-company",
            db: concurrent.db,
            now,
        })
    );
    const results = await Promise.allSettled(requests);
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(results.filter((result) => result.status === "rejected").length, 1);
    assert.equal(concurrent.state.auction.status, "AWAITING_WINNER_PAYMENT");
    assert.equal(concurrent.state.transactionIsolationLevel, "ReadCommitted");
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
        durationDays: 5,
        depositAmount: "750",
        startsAt: new Date(Date.now() - 60_000),
        startedAt: new Date(Date.now() - 60_000),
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
            status: "PUBLISHED",
            category: { id: "cat-1", name: "Metals" },
            company: { id: "seller-company", name: "BIKIA Seller" },
            media: [
                { id: "image-1", url: "https://media.example/image-1.jpg", type: "IMAGE", displayOrder: 0 },
                { id: "image-2", url: "https://media.example/image-2.jpg", type: "IMAGE", displayOrder: 1 },
                { id: "video-1", url: "https://media.example/video-1.mp4", type: "VIDEO", displayOrder: 2 },
            ],
        },
        bids: [{ amount: "12000", createdAt: new Date() }],
        deposits: [{ id: "dep-1" }],
        _count: { bids: 1, deposits: 1 },
    };
    const privateAuction = {
        ...sampleAuction,
        listing: { ...sampleAuction.listing, status: "PENDING_AI_REVIEW" },
    };

    const auctionDelegate = prisma.auction;
    const bidDelegate = prisma.bid;
    const depositDelegate = prisma.auctionDeposit;
    const userDelegate = prisma.user;
    const previousAccessSecret = process.env.ACCESS_TOKEN_SECRET_KEY;
    const originals = {
        findMany: auctionDelegate.findMany,
        count: auctionDelegate.count,
        findFirst: auctionDelegate.findFirst,
        bidFindFirst: bidDelegate.findFirst,
        depositCount: depositDelegate.count,
        userFindUnique: userDelegate.findUnique,
    };

    let companyListWhere;
    auctionDelegate.findMany = async ({ where }) => {
        if (where.listing.companyId) {
            companyListWhere = where;
            return [privateAuction];
        }
        return [sampleAuction];
    };
    auctionDelegate.count = async () => 1;
    auctionDelegate.findFirst = async () => sampleAuction;
    bidDelegate.findFirst = async () => ({ amount: "12000", createdAt: new Date() });
    depositDelegate.count = async () => 1;
    userDelegate.findUnique = async ({ where }) => ({
        id: where.id,
        companyId: "seller-company",
        status: "ACTIVE",
        roles: [{ name: "OWNER" }],
    });
    process.env.ACCESS_TOKEN_SECRET_KEY = "test-auction-owner-access-secret";

    t.after(() => {
        auctionDelegate.findMany = originals.findMany;
        auctionDelegate.count = originals.count;
        auctionDelegate.findFirst = originals.findFirst;
        bidDelegate.findFirst = originals.bidFindFirst;
        depositDelegate.count = originals.depositCount;
        userDelegate.findUnique = originals.userFindUnique;
        if (previousAccessSecret === undefined) delete process.env.ACCESS_TOKEN_SECRET_KEY;
        else process.env.ACCESS_TOKEN_SECRET_KEY = previousAccessSecret;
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
    assert.equal(listBody.data.items[0].minimumBidIncrement, "1000");
    assert.equal(listBody.data.items[0].durationDays, 5);
    assert.ok(listBody.data.items[0].startedAt);
    assert.ok(listBody.data.items[0].endsAt);

    const detailRes = await fetch(`${base}/${auctionId}`);
    assert.equal(detailRes.status, 200);
    const detailBody = await detailRes.json();
    assert.equal(detailBody.success, true);
    assert.equal(detailBody.data.ownDeposit, null);
    assert.equal(detailBody.data.participantCount, 1);
    assert.equal(detailBody.data.minimumBidIncrement, "1000");
    assert.equal(detailBody.data.durationDays, 5);
    assert.ok(detailBody.data.startedAt);
    assert.ok(detailBody.data.endsAt);
    assert.deepEqual(
        detailBody.data.listing.media.map(({ id, type, displayOrder }) => ({ id, type, displayOrder })),
        [
            { id: "image-1", type: "IMAGE", displayOrder: 0 },
            { id: "image-2", type: "IMAGE", displayOrder: 1 },
            { id: "video-1", type: "VIDEO", displayOrder: 2 },
        ]
    );

    const ownerToken = jwt.sign(
        { userId: "seller-user" },
        process.env.ACCESS_TOKEN_SECRET_KEY
    );
    const mineRes = await fetch(`${base}/mine`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(mineRes.status, 200);
    const mineBody = await mineRes.json();
    assert.equal(mineBody.data.items[0].listing.status, "PENDING_AI_REVIEW");
    assert.deepEqual(companyListWhere, { listing: { companyId: "seller-company" } });
});
