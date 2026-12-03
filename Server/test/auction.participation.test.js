import assert from "node:assert/strict";
import { test } from "node:test";
import {
    INITIAL_PARTICIPATION_WINDOW_MS,
    JOIN_EXTENSION_MS,
    JOIN_EXTENSION_WINDOW_MS,
    joinAuction,
    processAuctionDeadlines,
} from "../src/features/auction/auction.lifecycle.service.js";
import { startAuctionLifecycleWorker } from "../src/features/auction/auction.lifecycle.worker.js";
import { reviewListing } from "../src/features/admin/site.admin.service.js";

const PLATFORM_COMPANY_ID = "b1c2d3e4-0123-4567-89ab-cdef01234567";

const minorUnits = (value) => {
    const [whole, fraction = ""] = String(value).split(".");
    return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
};

const formatMinorUnits = (value) =>
    `${value / 100n}.${String(value % 100n).padStart(2, "0")}`;

const restorePlatformCompanyId = (t) => {
    const previous = process.env.PLATFORM_COMPANY_ID;
    process.env.PLATFORM_COMPANY_ID = PLATFORM_COMPANY_ID;
    t.after(() => {
        if (previous === undefined) {
            delete process.env.PLATFORM_COMPANY_ID;
        } else {
            process.env.PLATFORM_COMPANY_ID = previous;
        }
    });
};

const makeDeposit = (id, companyId, status = "PAID") => ({
    id,
    auctionId: "auction-1",
    userId: `user-${companyId}`,
    companyId,
    amount: "10.00",
    status,
});

const makeAuctionDb = ({
    now,
    deposits = [],
    status = "SCHEDULED",
    listingStatus = "PUBLISHED",
    originalDeadline = new Date(now.getTime() + 60_000),
    participationDeadline = originalDeadline,
    participationExtendedAt = null,
    usesPublicationBasedSchedule = true,
    failOnRefundCredit = false,
} = {}) => {
    const wallets = new Map();
    wallets.set(PLATFORM_COMPANY_ID, {
        id: "platform-wallet",
        companyId: PLATFORM_COMPANY_ID,
        balanceMinor: 0n,
        lockedBalanceMinor: deposits
            .filter((deposit) => deposit.status === "PAID")
            .reduce((sum, deposit) => sum + minorUnits(deposit.amount), 0n),
    });
    for (const deposit of deposits) {
        if (!wallets.has(deposit.companyId)) {
            wallets.set(deposit.companyId, {
                id: `wallet-${deposit.companyId}`,
                companyId: deposit.companyId,
                balanceMinor: minorUnits("100.00"),
                lockedBalanceMinor: 0n,
            });
        }
    }

    const state = {
        auction: {
            id: "auction-1",
            status,
            usesPublicationBasedSchedule,
            originalParticipationDeadline: originalDeadline,
            participationDeadline,
            participationExtendedAt,
            startsAt: null,
            endsAt: null,
            originalEndsAt: null,
            depositAmount: "10.00",
            listing: {
                id: "listing-1",
                companyId: "seller-company",
                status: listingStatus,
            },
            deposits,
        },
        wallets,
        transactions: [],
        notifications: [],
    };
    const members = new Map();
    for (const deposit of deposits) {
        members.set(deposit.userId, {
            id: deposit.userId,
            companyId: deposit.companyId,
            status: "ACTIVE",
            roles: [{ name: "BUYER" }],
            company: {
                id: deposit.companyId,
                verificationStatus: "VERIFIED",
                isPlatformAccount: false,
            },
        });
    }
    let tail = Promise.resolve();

    const walletRecord = (where) => {
        if (where.id) {
            return [...state.wallets.values()].find((wallet) => wallet.id === where.id) || null;
        }
        return state.wallets.get(where.companyId) || null;
    };
    const prismaWallet = (wallet) => wallet && ({
        id: wallet.id,
        companyId: wallet.companyId,
        balance: formatMinorUnits(wallet.balanceMinor),
        lockedBalance: formatMinorUnits(wallet.lockedBalanceMinor),
    });

    const db = {
        async $queryRaw() {},
        async $transaction(callback) {
            const previous = tail;
            let release;
            tail = new Promise((resolve) => {
                release = resolve;
            });
            await previous;
            const snapshot = {
                auction: {
                    ...state.auction,
                    listing: { ...state.auction.listing },
                    deposits: state.auction.deposits.map((deposit) => ({
                        ...deposit,
                        amount: String(deposit.amount),
                    })),
                },
                wallets: new Map(
                    [...state.wallets].map(([companyId, wallet]) => [
                        companyId,
                        { ...wallet },
                    ])
                ),
                transactions: [...state.transactions],
                notifications: [...state.notifications],
            };
            try {
                return await callback(db);
            } catch (error) {
                Object.assign(state, snapshot);
                throw error;
            } finally {
                release();
            }
        },
        company: {
            async findUnique({ where }) {
                if (where.id === PLATFORM_COMPANY_ID) {
                    return {
                        id: PLATFORM_COMPANY_ID,
                        isPlatformAccount: true,
                        wallet: prismaWallet(state.wallets.get(PLATFORM_COMPANY_ID)),
                        users: [],
                    };
                }
                return { id: where.id, isPlatformAccount: false };
            },
        },
        user: {
            async findUnique({ where }) {
                return members.get(where.id) || {
                    id: where.id,
                    companyId: where.id.replace("user-", ""),
                    status: "ACTIVE",
                    roles: [{ name: "BUYER" }],
                    company: {
                        id: where.id.replace("user-", ""),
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
                state.notifications.push(...data);
                return { count: data.length };
            },
        },
        auction: {
            async findMany({ where }) {
                if (!where.OR) return [];
                const due = where.OR.some((item) => {
                    if (
                        item.status !== state.auction.status ||
                        item.usesPublicationBasedSchedule !==
                            state.auction.usesPublicationBasedSchedule
                    ) {
                        return false;
                    }
                    const deadlineField = {
                        SCHEDULED: "participationDeadline",
                        ACTIVE: "endsAt",
                        AWAITING_WINNER_PAYMENT: "winnerPaymentDeadline",
                        OFFERED_TO_SECOND_BIDDER: "secondBidderPaymentDeadline",
                    }[item.status];
                    return Boolean(
                        deadlineField &&
                        item[deadlineField]?.lte &&
                        state.auction[deadlineField] <= item[deadlineField].lte
                    );
                });
                if (due) {
                    return [{ id: state.auction.id, status: state.auction.status }];
                }
                return [];
            },
            async findUnique() {
                return state.auction;
            },
            async update({ data }) {
                Object.assign(state.auction, data);
                return state.auction;
            },
        },
        auctionDeposit: {
            async create({ data }) {
                const deposit = {
                    id: `deposit-${state.auction.deposits.length + 1}`,
                    ...data,
                };
                state.auction.deposits.push(deposit);
                return deposit;
            },
            async update({ where, data }) {
                const deposit = state.auction.deposits.find((item) => item.id === where.id);
                Object.assign(deposit, data);
                return deposit;
            },
        },
        wallet: {
            async findUnique({ where }) {
                return prismaWallet(walletRecord(where));
            },
            async update({ where, data }) {
                const wallet = walletRecord(where);
                if (data.balance?.increment !== undefined) {
                    wallet.balanceMinor += minorUnits(data.balance.increment);
                }
                if (data.balance?.decrement !== undefined) {
                    wallet.balanceMinor -= minorUnits(data.balance.decrement);
                }
                if (data.lockedBalance?.increment !== undefined) {
                    wallet.lockedBalanceMinor += minorUnits(data.lockedBalance.increment);
                }
                if (data.lockedBalance?.decrement !== undefined) {
                    wallet.lockedBalanceMinor -= minorUnits(data.lockedBalance.decrement);
                }
                return prismaWallet(wallet);
            },
            async updateMany({ where, data }) {
                const wallet = walletRecord(where);
                if (!wallet) return { count: 0 };
                if (
                    where.balance?.gte !== undefined &&
                    wallet.balanceMinor < minorUnits(where.balance.gte)
                ) {
                    return { count: 0 };
                }
                if (
                    where.lockedBalance?.gte !== undefined &&
                    wallet.lockedBalanceMinor < minorUnits(where.lockedBalance.gte)
                ) {
                    return { count: 0 };
                }
                if (data.balance?.decrement !== undefined) {
                    wallet.balanceMinor -= minorUnits(data.balance.decrement);
                }
                if (data.lockedBalance?.decrement !== undefined) {
                    wallet.lockedBalanceMinor -= minorUnits(data.lockedBalance.decrement);
                }
                return { count: 1 };
            },
        },
        walletTransaction: {
            async create({ data }) {
                if (
                    failOnRefundCredit &&
                    data.idempotencyKey.endsWith(":refund-credit")
                ) {
                    throw new Error("simulated refund ledger failure");
                }
                if (state.transactions.some((item) =>
                    item.idempotencyKey === data.idempotencyKey
                )) {
                    throw new Error("duplicate idempotency key");
                }
                state.transactions.push(data);
                return data;
            },
        },
    };

    return {
        db,
        state,
        addMember(companyId) {
            members.set(companyId, {
                id: `user-${companyId}`,
                companyId,
                status: "ACTIVE",
                roles: [{ name: "BUYER" }],
                company: {
                    id: companyId,
                    verificationStatus: "VERIFIED",
                    isPlatformAccount: false,
                },
            });
            members.set(`user-${companyId}`, members.get(companyId));
            if (!state.wallets.has(companyId)) {
                state.wallets.set(companyId, {
                    id: `wallet-${companyId}`,
                    companyId,
                    balanceMinor: minorUnits("100.00"),
                    lockedBalanceMinor: 0n,
                });
            }
        },
    };
};

const makeReviewDb = ({ auction, failAuctionUpdate = false }) => {
    const state = {
        listing: {
            id: "listing-1",
            companyId: "seller-company",
            status: "PENDING_MANUAL_REVIEW",
            publishedAt: null,
            auction,
        },
    };
    const tx = {
        listing: {
            async findUnique() {
                return state.listing;
            },
            async update({ data }) {
                Object.assign(state.listing, data);
                return state.listing;
            },
        },
        auction: {
            async update({ data }) {
                if (failAuctionUpdate) {
                    throw new Error("simulated auction update failure");
                }
                Object.assign(state.listing.auction, data);
                return state.listing.auction;
            },
        },
        listingReview: {
            async create({ data }) {
                return { id: "review-1", ...data };
            },
        },
        adminAuditLog: {
            async create({ data }) {
                return { id: "audit-1", ...data };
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
    const db = {
        async $transaction(callback) {
            const snapshot = structuredClone(state);
            try {
                return await callback(tx);
            } catch (error) {
                Object.assign(state, snapshot);
                throw error;
            }
        },
    };
    return { db, state };
};

test("publishing initializes an auction deadline atomically from publishedAt", async () => {
    const now = new Date("2026-12-02T12:00:00.000Z");
    const originalDeadline = new Date(now.getTime() + INITIAL_PARTICIPATION_WINDOW_MS);
    const { db, state } = makeReviewDb({
        auction: {
            id: "auction-1",
            status: "SCHEDULED",
            usesPublicationBasedSchedule: true,
            originalParticipationDeadline: null,
            participationDeadline: null,
            participationExtendedAt: null,
        },
    });

    await reviewListing({
        listingId: "listing-1",
        actorId: "admin-1",
        decision: "APPROVE",
        db,
        now,
    });

    assert.equal(state.listing.publishedAt.getTime(), now.getTime());
    assert.equal(
        state.listing.auction.originalParticipationDeadline.getTime(),
        originalDeadline.getTime()
    );
    assert.equal(
        state.listing.auction.participationDeadline.getTime(),
        originalDeadline.getTime()
    );
    assert.equal(state.listing.auction.usesPublicationBasedSchedule, true);
});

test("publication rollback leaves both listing and auction unchanged on deadline-write failure", async () => {
    const previousListing = {
        id: "listing-1",
        companyId: "seller-company",
        status: "PENDING_MANUAL_REVIEW",
        publishedAt: null,
        auction: {
            id: "auction-1",
            status: "SCHEDULED",
            usesPublicationBasedSchedule: true,
            originalParticipationDeadline: null,
            participationDeadline: null,
            participationExtendedAt: null,
        },
    };
    const { db, state } = makeReviewDb({
        auction: previousListing.auction,
        failAuctionUpdate: true,
    });

    await assert.rejects(
        reviewListing({
            listingId: "listing-1",
            actorId: "admin-1",
            decision: "APPROVE",
            db,
            now: new Date("2026-12-02T12:00:00.000Z"),
        }),
        /simulated auction update failure/
    );
    assert.equal(state.listing.status, previousListing.status);
    assert.equal(state.listing.publishedAt, previousListing.publishedAt);
    assert.equal(state.listing.auction.usesPublicationBasedSchedule, true);
    assert.equal(state.listing.auction.participationDeadline, null);
});

test("republishing and cancelled auctions do not reset or initialize their participation schedule", async () => {
    const originalDeadline = new Date("2026-12-10T12:00:00.000Z");
    const republished = makeReviewDb({
        auction: {
            id: "auction-1",
            status: "SCHEDULED",
            usesPublicationBasedSchedule: true,
            originalParticipationDeadline: originalDeadline,
            participationDeadline: new Date(originalDeadline.getTime() + JOIN_EXTENSION_MS),
            participationExtendedAt: new Date("2026-12-09T12:00:00.000Z"),
        },
    });
    await reviewListing({
        listingId: "listing-1",
        actorId: "admin-1",
        decision: "APPROVE",
        db: republished.db,
        now: new Date("2026-12-12T12:00:00.000Z"),
    });
    assert.equal(
        republished.state.listing.auction.originalParticipationDeadline.getTime(),
        originalDeadline.getTime()
    );
    assert.equal(
        republished.state.listing.auction.participationDeadline.getTime(),
        originalDeadline.getTime() + JOIN_EXTENSION_MS
    );

    const cancelled = makeReviewDb({
        auction: {
            id: "auction-2",
            status: "CANCELLED",
            usesPublicationBasedSchedule: true,
            originalParticipationDeadline: null,
            participationDeadline: null,
            participationExtendedAt: null,
        },
    });
    await reviewListing({
        listingId: "listing-1",
        actorId: "admin-1",
        decision: "APPROVE",
        db: cancelled.db,
        now: new Date("2026-12-12T12:00:00.000Z"),
    });
    assert.equal(cancelled.state.listing.auction.status, "CANCELLED");
    assert.equal(cancelled.state.listing.auction.participationDeadline, null);
});

test("the first company can join without extending the participation deadline", async (t) => {
    restorePlatformCompanyId(t);
    const originalDeadline = new Date("2026-12-10T12:00:00.000Z");
    const now = new Date("2026-12-08T12:00:00.000Z");
    const fixture = makeAuctionDb({
        now,
        originalDeadline,
        participationDeadline: originalDeadline,
    });
    fixture.addMember("buyer-one");

    const result = await joinAuction({
        auctionId: "auction-1",
        userId: "user-buyer-one",
        companyId: "buyer-one",
        db: fixture.db,
        now,
    });

    assert.equal(result.deposit.status, "PAID");
    assert.equal(fixture.state.auction.deposits.length, 1);
    assert.equal(fixture.state.auction.participationDeadline.getTime(), originalDeadline.getTime());
    assert.equal(fixture.state.auction.participationExtendedAt, null);
});

test("a pending deposit does not count toward the second-company extension", async (t) => {
    restorePlatformCompanyId(t);
    const originalDeadline = new Date("2026-12-10T12:00:00.000Z");
    const now = new Date(originalDeadline.getTime() - 60 * 60 * 1000);
    const fixture = makeAuctionDb({
        now,
        deposits: [makeDeposit("deposit-pending", "buyer-one", "PENDING")],
        originalDeadline,
        participationDeadline: originalDeadline,
    });
    fixture.addMember("buyer-two");

    const result = await joinAuction({
        auctionId: "auction-1",
        userId: "user-buyer-two",
        companyId: "buyer-two",
        db: fixture.db,
        now,
    });

    assert.equal(result.deposit.status, "PAID");
    assert.equal(fixture.state.auction.deposits[0].status, "PENDING");
    assert.equal(fixture.state.auction.participationDeadline.getTime(), originalDeadline.getTime());
    assert.equal(fixture.state.auction.participationExtendedAt, null);
});

test("the second paid company extends exactly once to the original deadline plus 24 hours", async (t) => {
    restorePlatformCompanyId(t);
    const originalDeadline = new Date("2026-12-10T12:00:00.000Z");
    const now = new Date(originalDeadline.getTime() - JOIN_EXTENSION_WINDOW_MS);
    const first = makeDeposit("deposit-1", "buyer-one");
    const fixture = makeAuctionDb({
        now,
        deposits: [first],
        originalDeadline,
        participationDeadline: originalDeadline,
    });
    fixture.addMember("buyer-two");

    const result = await joinAuction({
        auctionId: "auction-1",
        userId: "user-buyer-two",
        companyId: "buyer-two",
        db: fixture.db,
        now,
    });

    assert.equal(result.deposit.status, "PAID");
    assert.equal(
        result.auction.participationDeadline.getTime(),
        originalDeadline.getTime() + JOIN_EXTENSION_MS
    );
    assert.equal(result.auction.participationExtendedAt.getTime(), now.getTime());
    assert.equal(fixture.state.auction.deposits.length, 2);
});

test("a second company outside the final 24 hours and later companies do not extend", async (t) => {
    restorePlatformCompanyId(t);
    const originalDeadline = new Date("2026-12-10T12:00:00.000Z");
    const beforeWindow = new Date(
        originalDeadline.getTime() - JOIN_EXTENSION_WINDOW_MS - 1
    );
    const fixture = makeAuctionDb({
        now: beforeWindow,
        deposits: [makeDeposit("deposit-1", "buyer-one")],
        originalDeadline,
        participationDeadline: originalDeadline,
    });
    fixture.addMember("buyer-two");
    fixture.addMember("buyer-three");

    await joinAuction({
        auctionId: "auction-1",
        userId: "user-buyer-two",
        companyId: "buyer-two",
        db: fixture.db,
        now: beforeWindow,
    });
    const thirdJoinTime = new Date(originalDeadline.getTime() - 60 * 60 * 1000);
    await joinAuction({
        auctionId: "auction-1",
        userId: "user-buyer-three",
        companyId: "buyer-three",
        db: fixture.db,
        now: thirdJoinTime,
    });

    assert.equal(
        fixture.state.auction.participationDeadline.getTime(),
        originalDeadline.getTime()
    );
    assert.equal(fixture.state.auction.participationExtendedAt, null);
});

test("a company cannot join at or after the participation deadline", async (t) => {
    restorePlatformCompanyId(t);
    const deadline = new Date("2026-12-10T12:00:00.000Z");
    const fixture = makeAuctionDb({
        now: deadline,
        deposits: [makeDeposit("deposit-1", "buyer-one")],
        originalDeadline: deadline,
        participationDeadline: deadline,
    });
    fixture.addMember("buyer-two");

    await assert.rejects(
        joinAuction({
            auctionId: "auction-1",
            userId: "user-buyer-two",
            companyId: "buyer-two",
            db: fixture.db,
            now: deadline,
        }),
        { status: 409 }
    );
    assert.equal(fixture.state.auction.deposits.length, 1);
    assert.equal(fixture.state.auction.participationDeadline.getTime(), deadline.getTime());
});

test("concurrent second and third company joins produce at most one extension", async (t) => {
    restorePlatformCompanyId(t);
    const originalDeadline = new Date("2026-12-10T12:00:00.000Z");
    const now = new Date(originalDeadline.getTime() - 2 * 60 * 60 * 1000);
    const fixture = makeAuctionDb({
        now,
        deposits: [makeDeposit("deposit-1", "buyer-one")],
        originalDeadline,
        participationDeadline: originalDeadline,
    });
    fixture.addMember("buyer-two");
    fixture.addMember("buyer-three");

    await Promise.all([
        joinAuction({
            auctionId: "auction-1",
            userId: "user-buyer-two",
            companyId: "buyer-two",
            db: fixture.db,
            now,
        }),
        joinAuction({
            auctionId: "auction-1",
            userId: "user-buyer-three",
            companyId: "buyer-three",
            db: fixture.db,
            now,
        }),
    ]);

    assert.equal(fixture.state.auction.deposits.length, 3);
    assert.equal(
        fixture.state.auction.participationDeadline.getTime(),
        originalDeadline.getTime() + JOIN_EXTENSION_MS
    );
    assert.equal(
        fixture.state.auction.deposits.filter((deposit) => deposit.status === "PAID").length,
        3
    );
});

test("an uninitialized legacy scheduled auction is not changed by deadline processing", async () => {
    const now = new Date("2026-12-10T12:00:00.000Z");
    const fixture = makeAuctionDb({
        now,
        usesPublicationBasedSchedule: null,
        originalDeadline: null,
        participationDeadline: null,
    });

    assert.equal(await processAuctionDeadlines({ db: fixture.db, now }), 0);
    assert.equal(fixture.state.auction.status, "SCHEDULED");
    assert.equal(fixture.state.auction.participationDeadline, null);
});

test("legacy active, payment-pending, and terminal auctions are not processed", async () => {
    const now = new Date("2026-12-10T12:00:00.000Z");
    for (const status of [
        "ACTIVE",
        "AWAITING_WINNER_PAYMENT",
        "OFFERED_TO_SECOND_BIDDER",
        "CANCELLED",
        "SOLD",
        "NO_SALE",
    ]) {
        const fixture = makeAuctionDb({
            now,
            status,
            usesPublicationBasedSchedule: null,
        });
        fixture.state.auction.endsAt = new Date(now.getTime() - 1);
        fixture.state.auction.winnerPaymentDeadline = new Date(now.getTime() - 1);
        fixture.state.auction.secondBidderPaymentDeadline = new Date(now.getTime() - 1);

        assert.equal(await processAuctionDeadlines({ db: fixture.db, now }), 0);
        assert.equal(fixture.state.auction.status, status);
        assert.equal(fixture.state.auction.endsAt.getTime(), now.getTime() - 1);
    }
});

test("a due auction with no paid participants is cancelled without wallet transactions", async () => {
    const now = new Date("2026-12-10T12:00:00.000Z");
    const fixture = makeAuctionDb({
        now,
        originalDeadline: new Date(now.getTime() - 1),
        participationDeadline: new Date(now.getTime() - 1),
    });

    assert.equal(await processAuctionDeadlines({ db: fixture.db, now }), 1);
    assert.equal(fixture.state.auction.status, "CANCELLED");
    assert.equal(fixture.state.auction.cancellationReason, "INSUFFICIENT_PARTICIPANTS");
    assert.equal(fixture.state.transactions.length, 0);
});

test("seller deposits do not count as participants and all paid deposits refund once on cancellation", async (t) => {
    restorePlatformCompanyId(t);
    const now = new Date("2026-12-10T12:00:00.000Z");
    const fixture = makeAuctionDb({
        now,
        deposits: [
            makeDeposit("seller-deposit", "seller-company"),
            makeDeposit("buyer-deposit", "buyer-one"),
        ],
        originalDeadline: new Date(now.getTime() - 1),
        participationDeadline: new Date(now.getTime() - 1),
    });
    const sellerBalanceBefore = fixture.state.wallets.get("seller-company").balanceMinor;
    const buyerBalanceBefore = fixture.state.wallets.get("buyer-one").balanceMinor;

    assert.equal(await processAuctionDeadlines({ db: fixture.db, now }), 1);
    assert.equal(fixture.state.auction.status, "CANCELLED");
    assert.deepEqual(
        fixture.state.auction.deposits.map((deposit) => deposit.status),
        ["REFUNDED", "REFUNDED"]
    );
    assert.equal(
        fixture.state.wallets.get("seller-company").balanceMinor,
        sellerBalanceBefore + minorUnits("10.00")
    );
    assert.equal(
        fixture.state.wallets.get("buyer-one").balanceMinor,
        buyerBalanceBefore + minorUnits("10.00")
    );
    assert.equal(fixture.state.transactions.length, 4);
    assert.equal(
        new Set(fixture.state.transactions.map((transaction) => transaction.idempotencyKey)).size,
        4
    );

    assert.equal(await processAuctionDeadlines({ db: fixture.db, now }), 0);
    assert.equal(fixture.state.transactions.length, 4);
    assert.equal(
        fixture.state.wallets.get("seller-company").balanceMinor,
        sellerBalanceBefore + minorUnits("10.00")
    );
    assert.equal(
        fixture.state.wallets.get("buyer-one").balanceMinor,
        buyerBalanceBefore + minorUnits("10.00")
    );
});

test("a due auction with fewer than two paid companies refunds atomically and retries after failure", async (t) => {
    restorePlatformCompanyId(t);
    const now = new Date("2026-12-10T12:00:00.000Z");
    const fixture = makeAuctionDb({
        now,
        deposits: [makeDeposit("deposit-1", "buyer-one")],
        originalDeadline: new Date(now.getTime() - 1),
        participationDeadline: new Date(now.getTime() - 1),
        failOnRefundCredit: true,
    });
    const errors = [];
    const logger = { error: (...args) => errors.push(args) };

    assert.equal(
        await processAuctionDeadlines({ db: fixture.db, now, logger }),
        0
    );
    assert.equal(fixture.state.auction.status, "SCHEDULED");
    assert.equal(fixture.state.auction.deposits[0].status, "PAID");
    assert.equal(fixture.state.wallets.get("buyer-one").balanceMinor, minorUnits("100.00"));
    assert.equal(
        fixture.state.wallets.get(PLATFORM_COMPANY_ID).lockedBalanceMinor,
        minorUnits("10.00")
    );
    assert.equal(fixture.state.transactions.length, 0);
    assert.equal(errors.length, 1);

    fixture.db.walletTransaction.create = async ({ data }) => {
        if (fixture.state.transactions.some((item) =>
            item.idempotencyKey === data.idempotencyKey
        )) {
            throw new Error("duplicate idempotency key");
        }
        fixture.state.transactions.push(data);
        return data;
    };

    assert.equal(await processAuctionDeadlines({ db: fixture.db, now, logger }), 1);
    assert.equal(fixture.state.auction.status, "CANCELLED");
    assert.equal(fixture.state.auction.cancellationReason, "INSUFFICIENT_PARTICIPANTS");
    assert.equal(fixture.state.auction.deposits[0].status, "REFUNDED");
    assert.equal(fixture.state.wallets.get("buyer-one").balanceMinor, minorUnits("110.00"));
    assert.equal(
        fixture.state.wallets.get(PLATFORM_COMPANY_ID).lockedBalanceMinor,
        0n
    );
    assert.equal(fixture.state.transactions.length, 2);

    assert.equal(await processAuctionDeadlines({ db: fixture.db, now, logger }), 0);
    assert.equal(fixture.state.transactions.length, 2);
});

test("a due auction with two paid companies activates at processing time exactly once", async () => {
    const now = new Date("2026-12-10T12:00:00.000Z");
    const fixture = makeAuctionDb({
        now,
        deposits: [
            makeDeposit("deposit-1", "buyer-one"),
            makeDeposit("deposit-2", "buyer-two"),
        ],
        originalDeadline: new Date(now.getTime() - 1),
        participationDeadline: new Date(now.getTime() - 1),
    });
    fixture.state.auction.startsAt = null;
    fixture.addMember("buyer-two");

    assert.equal(await processAuctionDeadlines({ db: fixture.db, now }), 1);
    assert.equal(fixture.state.auction.status, "ACTIVE");
    assert.equal(fixture.state.auction.startsAt.getTime(), now.getTime());
    assert.equal(
        fixture.state.auction.endsAt.getTime(),
        now.getTime() + 48 * 60 * 60 * 1000
    );
    assert.equal(
        fixture.state.auction.originalEndsAt.getTime(),
        fixture.state.auction.endsAt.getTime()
    );
    assert.equal(await processAuctionDeadlines({ db: fixture.db, now }), 0);
});

test("the lifecycle worker runs immediately, polls, and can be stopped", async () => {
    let tick;
    let cleared = false;
    let calls = 0;
    let completeFirstRun;
    const firstRun = new Promise((resolve) => {
        completeFirstRun = resolve;
    });
    let completeInitialCall;
    const initialCall = new Promise((resolve) => {
        completeInitialCall = resolve;
    });
    const stop = startAuctionLifecycleWorker({
        intervalMs: 1_000,
        runLifecycle: async () => {
            calls += 1;
            if (calls === 1) {
                completeInitialCall();
                await firstRun;
            }
        },
        setIntervalFn(callback, intervalMs) {
            assert.equal(intervalMs, 1_000);
            tick = callback;
            return { unref() {} };
        },
        clearIntervalFn() {
            cleared = true;
        },
    });
    await initialCall;
    completeFirstRun();
    await new Promise((resolve) => setImmediate(resolve));
    tick();
    await new Promise((resolve) => setImmediate(resolve));
    await stop();

    assert.equal(calls, 2);
    assert.equal(cleared, true);
});

test("starting the worker more than once in a process reuses the active worker", async () => {
    let intervalCount = 0;
    let calls = 0;
    let completeInitialCall;
    const initialCall = new Promise((resolve) => {
        completeInitialCall = resolve;
    });
    const options = {
        runLifecycle: async () => {
            calls += 1;
            completeInitialCall();
        },
        setIntervalFn(callback, intervalMs) {
            assert.equal(intervalMs, 15_000);
            intervalCount += 1;
            return { unref() {} };
        },
        clearIntervalFn() {},
    };

    const stopFirst = startAuctionLifecycleWorker(options);
    const stopSecond = startAuctionLifecycleWorker({
        ...options,
        runLifecycle: async () => {
            throw new Error("duplicate worker should not run");
        },
    });

    assert.equal(stopSecond, stopFirst);
    assert.equal(intervalCount, 1);
    await initialCall;
    await stopFirst();
    assert.equal(calls, 1);
});

test("stopping before the initial worker cycle prevents that cycle from starting", async () => {
    let calls = 0;
    const stop = startAuctionLifecycleWorker({
        runLifecycle: async () => {
            calls += 1;
        },
        setIntervalFn() {
            return {};
        },
        clearIntervalFn() {},
    });

    await stop();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(calls, 0);
});

test("worker stop waits for an in-flight cycle and prevents future polling", async () => {
    let tick;
    let cleared = false;
    let calls = 0;
    let beginRun;
    const runStarted = new Promise((resolve) => {
        beginRun = resolve;
    });
    let finishRun;
    const runCompletion = new Promise((resolve) => {
        finishRun = resolve;
    });
    const stop = startAuctionLifecycleWorker({
        runLifecycle: () => {
            calls += 1;
            beginRun();
            return runCompletion;
        },
        setIntervalFn(callback) {
            tick = callback;
            return {};
        },
        clearIntervalFn() {
            cleared = true;
        },
    });

    await runStarted;
    let stopped = false;
    const stopping = stop().then(() => {
        stopped = true;
    });
    tick();
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(cleared, true);
    assert.equal(stopped, false);
    assert.equal(calls, 1);

    finishRun();
    await stopping;
    assert.equal(stopped, true);
    assert.equal(calls, 1);
});
