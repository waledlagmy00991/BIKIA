import assert from "node:assert/strict";
import { test } from "node:test";
import { Prisma, WalletTransactionType } from "../src/generated/prisma/client.ts";
import { approvePurchaseRequestService } from "../src/features/purchaseRequest/approve/approve.purchase.request.service.js";
import { rejectPurchaseRequestService } from "../src/features/purchaseRequest/reject/reject.purchase.request.service.js";
import { cancelPurchaseRequestService } from "../src/features/purchaseRequest/cancel/cancel.purchase.request.service.js";
import { payPurchaseOrder } from "../src/features/purchaseRequest/pay/pay.purchase.request.service.js";
import { expireApprovedPurchaseRequests } from "../src/features/auction/auction.lifecycle.service.js";
import {
    confirmOrderDelivery,
    updateOrderShipping,
} from "../src/features/auction/order.service.js";
import { listNotifications } from "../src/features/notifications/notification.service.js";
import { calculateOrderTotal } from "../src/features/auction/money.js";

const decimal = (value) => new Prisma.Decimal(String(value));
const PLATFORM_COMPANY_ID = "b1c2d3e4-0123-4567-89ab-cdef01234567";

const makePurchaseDb = () => {
    const now = new Date("2026-12-01T10:00:00.000Z");
    const state = {
        listing: {
            id: "00000000-0000-4000-8000-000000000101",
            companyId: "seller-company",
            managerId: "seller-user",
            salesMethod: "FIXED_PRICE",
            status: "PUBLISHED",
            type: "DYNAMIC",
            title: "Clean copper wire",
            description: "Sorted copper wire, ready for processing.",
            unit: "kg",
            condition: "USED",
            storageRequirements: null,
            defects: null,
            specifications: { grade: "A" },
            shippingResponsibility: "ANY",
            price: decimal("0.01"),
            availableQuantity: decimal("0.5"),
            reservedQuantity: decimal("0"),
            minimumOrderQuantity: decimal("0.5"),
        },
        request: {
            id: "00000000-0000-4000-8000-000000000102",
            listingId: "00000000-0000-4000-8000-000000000101",
            buyerCompanyId: "buyer-company",
            buyerUserId: "buyer-user",
            requestedQuantity: decimal("0.5"),
            listingPriceAtRequest: decimal("0.01"),
            status: "PENDING",
            inventoryReserved: false,
            paymentDeadline: null,
        },
        order: null,
        buyerWallet: {
            id: "buyer-wallet",
            companyId: "buyer-company",
            balance: decimal("1.00"),
            lockedBalance: decimal("0"),
        },
        platformWallet: {
            id: "platform-wallet",
            companyId: PLATFORM_COMPANY_ID,
            balance: decimal("0"),
            lockedBalance: decimal("0"),
        },
        ledger: [],
        notifications: [],
        lockQueries: [],
    };
    state.requests = new Map([[state.request.id, state.request]]);
    state.orders = new Map();
    state.buyerWallets = new Map([
        [state.buyerWallet.companyId, state.buyerWallet],
        ["buyer-company-2", {
            id: "buyer-wallet-2",
            companyId: "buyer-company-2",
            balance: decimal("10.00"),
            lockedBalance: decimal("0"),
        }],
    ]);

    let tail = Promise.resolve();
    const db = {
        async $transaction(callback) {
            let release;
            const previous = tail;
            tail = new Promise((resolve) => {
                release = resolve;
            });
            await previous;
            try {
                return await callback(db);
            } finally {
                release();
            }
        },
        async $queryRaw(strings, ...values) {
            state.lockQueries.push({ sql: strings.join("?"), values });
            return [];
        },
        company: {
            async findUnique({ where }) {
                if (where.id !== PLATFORM_COMPANY_ID) return null;
                return {
                    id: PLATFORM_COMPANY_ID,
                    isPlatformAccount: true,
                    wallet: state.platformWallet,
                    users: [],
                };
            },
        },
        listing: {
            async findUnique() {
                return { ...state.listing };
            },
            async updateMany({ where, data }) {
                if (
                    (where.status && where.status !== state.listing.status) ||
                    (where.availableQuantity?.gte &&
                        !state.listing.availableQuantity.greaterThanOrEqualTo(where.availableQuantity.gte)) ||
                    (where.reservedQuantity?.gte &&
                        !state.listing.reservedQuantity.greaterThanOrEqualTo(where.reservedQuantity.gte))
                ) {
                    return { count: 0 };
                }
                if (data.availableQuantity?.decrement) {
                    state.listing.availableQuantity =
                        state.listing.availableQuantity.minus(data.availableQuantity.decrement);
                }
                if (data.availableQuantity?.increment) {
                    state.listing.availableQuantity =
                        state.listing.availableQuantity.plus(data.availableQuantity.increment);
                }
                if (data.reservedQuantity?.decrement) {
                    state.listing.reservedQuantity =
                        state.listing.reservedQuantity.minus(data.reservedQuantity.decrement);
                }
                if (data.status) state.listing.status = data.status;
                return { count: 1 };
            },
        },
        purchaseRequest: {
            async findUnique({ where, select, include }) {
                const request = state.requests.get(where.id);
                if (!request) return null;
                const order = [...state.orders.values()].find((item) => item.purchaseRequestId === request.id);
                if (select?.listingId) return { listingId: request.listingId };
                if (select?.order) {
                    return { order: order ? { id: order.id } : null };
                }
                if (include?.listing && include?.order) {
                    return { ...request, listing: { ...state.listing }, order };
                }
                if (include?.listing) return { ...request, listing: { ...state.listing } };
                if (include?.order) return { ...request, order };
                return { ...request };
            },
            async findFirst({ where, select, include }) {
                if (where.id && where.buyerCompanyId) {
                    const request = state.requests.get(where.id);
                    if (!request || request.buyerCompanyId !== where.buyerCompanyId) return null;
                    if (include?.listing) {
                        return {
                            ...request,
                            listing: { ...state.listing },
                            order: [...state.orders.values()].find((item) => item.purchaseRequestId === request.id) ?? null,
                        };
                    }
                    if (select?.listingId) {
                        return { listingId: request.listingId };
                    }
                    return { ...request };
                }
                for (const request of state.requests.values()) {
                    if (
                        request.listingId === where.listingId &&
                        request.buyerCompanyId === where.buyerCompanyId &&
                        where.status?.in?.includes(request.status)
                    ) {
                        return { ...request };
                    }
                    if (
                        request.listingId === where.listingId &&
                        request.status === where.status &&
                        request.id !== where.id?.not
                    ) {
                        return select ? { id: request.id } : { ...request };
                    }
                }
                return null;
            },
            async findMany({ where }) {
                return [...state.requests.values()]
                    .filter((request) =>
                        request.status === where.status &&
                        (!where.listingId || request.listingId === where.listingId) &&
                        request.id !== where.id?.not &&
                        (!where.paymentDeadline?.lte ||
                            (request.paymentDeadline && request.paymentDeadline <= where.paymentDeadline.lte))
                    )
                    .map((request) => ({
                        ...request,
                        order: [...state.orders.values()].find((item) => item.purchaseRequestId === request.id) ?? null,
                    }));
            },
            async update({ where, data }) {
                const request = state.requests.get(where.id);
                Object.assign(request, data);
                return { ...request };
            },
        },
        order: {
            async create({ data }) {
                const order = {
                    id: "00000000-0000-4000-8000-000000000103",
                    ...data,
                    shippingStatus: "NOT_STARTED",
                    escrowReleaseAt: null,
                    paidAt: null,
                };
                while (state.orders.has(order.id)) {
                    order.id = `00000000-0000-4000-8000-0000000001${String(state.orders.size + 3).padStart(2, "0")}`;
                }
                state.orders.set(order.id, order);
                if (!state.order) state.order = order;
                return { ...order };
            },
            async findUnique({ where, select, include }) {
                const order = state.orders.get(where.id) ?? (state.order?.id === where.id ? state.order : null);
                if (!order) return null;
                if (select) {
                    return {
                        listingId: order.listingId,
                        purchaseRequestId: order.purchaseRequestId,
                    };
                }
                if (include?.purchaseRequest) {
                    const request = state.requests.get(order.purchaseRequestId);
                    return {
                        ...order,
                        purchaseRequest: { ...request },
                        listing: { ...state.listing },
                    };
                }
                if (include?.listing) {
                    return { ...order, listing: { ...state.listing } };
                }
                return { ...order };
            },
            async update({ where, data }) {
                const order = state.orders.get(where.id) ?? state.order;
                Object.assign(order, data);
                return { ...order };
            },
        },
        user: {
            async findUnique({ where }) {
                if (where.id === "buyer-user" || where.id === "buyer-user-2") {
                    const buyerCompanyId = where.id === "buyer-user" ? "buyer-company" : "buyer-company-2";
                    return {
                        id: where.id,
                        companyId: buyerCompanyId,
                        status: "ACTIVE",
                        roles: [{ name: "BUYER" }],
                        company: { id: buyerCompanyId, isPlatformAccount: false },
                    };
                }
                if (where.id === "seller-user") {
                    return {
                        id: "seller-user",
                        companyId: "seller-company",
                        status: "ACTIVE",
                        roles: [{ name: "SELLER" }],
                        company: { id: "seller-company", isPlatformAccount: false },
                    };
                }
                return null;
            },
            async findMany() {
                return [];
            },
        },
        wallet: {
            async findUnique({ where }) {
                if (where.id === state.platformWallet.id || where.companyId === PLATFORM_COMPANY_ID) {
                    return state.platformWallet;
                }
                return [...state.buyerWallets.values()].find((wallet) =>
                    wallet.companyId === where.companyId || wallet.id === where.id
                ) ?? null;
            },
            async updateMany({ where, data }) {
                const wallet = where.id === state.platformWallet.id
                    ? state.platformWallet
                    : [...state.buyerWallets.values()].find((item) => item.id === where.id);
                if (!wallet) {
                    return { count: 0 };
                }
                if (where.balance?.gte && !wallet.balance.greaterThanOrEqualTo(where.balance.gte)) {
                    return { count: 0 };
                }
                if (where.lockedBalance?.gte && !wallet.lockedBalance.greaterThanOrEqualTo(where.lockedBalance.gte)) {
                    return { count: 0 };
                }
                if (data.balance?.decrement) {
                    wallet.balance = wallet.balance.minus(data.balance.decrement);
                }
                if (data.lockedBalance?.decrement) {
                    wallet.lockedBalance = wallet.lockedBalance.minus(data.lockedBalance.decrement);
                }
                return { count: 1 };
            },
            async update({ where, data }) {
                const wallet = where.id === state.platformWallet.id
                    ? state.platformWallet
                    : [...state.buyerWallets.values()].find((item) => item.id === where.id);
                if (data.lockedBalance?.increment) {
                    wallet.lockedBalance = wallet.lockedBalance.plus(data.lockedBalance.increment);
                }
                if (data.balance?.increment) {
                    wallet.balance = wallet.balance.plus(data.balance.increment);
                }
                if (data.lockedBalance?.decrement) {
                    wallet.lockedBalance = wallet.lockedBalance.minus(data.lockedBalance.decrement);
                }
                return wallet;
            },
            async create({ data }) {
                const wallet = {
                    id: `wallet-${data.companyId}`,
                    companyId: data.companyId,
                    balance: data.balance,
                    lockedBalance: decimal("0"),
                };
                state.buyerWallets.set(data.companyId, wallet);
                return wallet;
            },
        },
        walletTransaction: {
            async create({ data }) {
                state.ledger.push(data);
                return data;
            },
        },
        userNotification: {
            async createMany({ data, skipDuplicates }) {
                assert.equal(skipDuplicates, true);
                state.notifications.push(...data);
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
    };
    return { db, state, now };
};

test("fixed-price order total rounds once using HALF_UP", () => {
    assert.equal(calculateOrderTotal("0.5", "0.01").toFixed(2), "0.01");
    assert.equal(calculateOrderTotal("0.05", "0.10").toFixed(2), "0.01");
});

test("approval creates one unpaid order without reserving inventory and concurrent payment charges once", async (t) => {
    const previousPlatformId = process.env.PLATFORM_COMPANY_ID;
    process.env.PLATFORM_COMPANY_ID = PLATFORM_COMPANY_ID;
    t.after(() => {
        if (previousPlatformId === undefined) delete process.env.PLATFORM_COMPANY_ID;
        else process.env.PLATFORM_COMPANY_ID = previousPlatformId;
    });
    const { db, state, now } = makePurchaseDb();
    const approval = await approvePurchaseRequestService({
        requestId: state.request.id,
        userId: "seller-user",
        companyId: "seller-company",
        roles: ["SELLER"],
        db,
        now,
    });

    assert.equal(approval.status, "APPROVED");
    assert.equal(approval.inventoryReserved, false);
    assert.equal(approval.paymentDeadline.getTime(), now.getTime() + 72 * 60 * 60 * 1000);
    assert.equal(state.listing.availableQuantity.toString(), "0.5");
    assert.equal(state.listing.reservedQuantity.toString(), "0");
    assert.equal(state.order.status, "AWAITING_PAYMENT");
    assert.equal(state.order.amount.toFixed(2), "0.01");
    assert.deepEqual(state.order.productSnapshot, approval.listingSnapshot);

    const payments = await Promise.allSettled([
        payPurchaseOrder({
            orderId: state.order.id,
            userId: "buyer-user",
            companyId: "buyer-company",
            db,
            now,
        }),
        payPurchaseOrder({
            orderId: state.order.id,
            userId: "buyer-user",
            companyId: "buyer-company",
            db,
            now,
        }),
    ]);

    const failedPayments = payments.filter(({ status }) => status === "rejected");
    assert.equal(payments.filter(({ status }) => status === "fulfilled").length, 1, failedPayments[0]?.reason?.message);
    assert.equal(payments.filter(({ status }) => status === "rejected").length, 1);
    assert.equal(state.request.status, "PAID");
    assert.equal(state.order.status, "ESCROW");
    assert.equal(state.order.escrowAmount.toFixed(2), "0.01");
    assert.equal(state.buyerWallet.balance.toFixed(2), "0.99");
    assert.equal(state.platformWallet.lockedBalance.toFixed(2), "0.01");
    assert.deepEqual(
        state.ledger.map(({ type }) => type),
        [WalletTransactionType.FIXED_PRICE_PAYMENT, WalletTransactionType.ESCROW_LOCK]
    );
    assert.equal(state.listing.availableQuantity.toString(), "0");
    assert.equal(state.listing.status, "SOLD");
    assert.equal(state.ledger.length, 2);
    assert.deepEqual(
        state.ledger.map(({ amount }) => amount.toFixed(2)),
        ["0.01", "0.01"]
    );
    assert.equal(state.lockQueries.filter(({ sql }) => sql.includes('"Order"')).length, 2);
});

test("competing dynamic orders cannot consume more inventory than is available", async (t) => {
    const previousPlatformId = process.env.PLATFORM_COMPANY_ID;
    process.env.PLATFORM_COMPANY_ID = PLATFORM_COMPANY_ID;
    t.after(() => {
        if (previousPlatformId === undefined) delete process.env.PLATFORM_COMPANY_ID;
        else process.env.PLATFORM_COMPANY_ID = previousPlatformId;
    });
    const { db, state, now } = makePurchaseDb();
    state.listing.availableQuantity = decimal("1");
    state.request.requestedQuantity = decimal("0.75");
    await approvePurchaseRequestService({
        requestId: state.request.id,
        userId: "seller-user",
        companyId: "seller-company",
        roles: ["SELLER"],
        db,
        now,
    });

    const secondRequest = {
        ...state.request,
        id: "00000000-0000-4000-8000-000000000106",
        buyerCompanyId: "buyer-company-2",
        buyerUserId: "buyer-user-2",
        requestedQuantity: decimal("0.75"),
        status: "PENDING",
        paymentDeadline: null,
        inventoryReserved: false,
    };
    state.requests.set(secondRequest.id, secondRequest);
    await approvePurchaseRequestService({
        requestId: secondRequest.id,
        userId: "seller-user",
        companyId: "seller-company",
        roles: ["SELLER"],
        db,
        now,
    });
    const [firstOrder, secondOrder] = [...state.orders.values()];

    const results = await Promise.allSettled([
        payPurchaseOrder({
            orderId: firstOrder.id,
            userId: "buyer-user",
            companyId: "buyer-company",
            db,
            now,
        }),
        payPurchaseOrder({
            orderId: secondOrder.id,
            userId: "buyer-user-2",
            companyId: "buyer-company-2",
            db,
            now,
        }),
    ]);

    assert.equal(results.filter(({ status }) => status === "fulfilled").length, 1);
    assert.equal(results.filter(({ status }) => status === "rejected").length, 1);
    assert.deepEqual(
        [...state.orders.values()].map(({ status }) => status).sort(),
        ["CANCELLED", "ESCROW"]
    );
    assert.equal(state.listing.availableQuantity.toString(), "0.25");
    assert.equal(state.ledger.length, 2);
    assert.equal(state.platformWallet.lockedBalance.toFixed(2), "0.01");
});

test("unpaid approved purchase expires after its deadline without changing available inventory", async () => {
    const { db, state, now } = makePurchaseDb();
    await approvePurchaseRequestService({
        requestId: state.request.id,
        userId: "seller-user",
        companyId: "seller-company",
        roles: ["SELLER"],
        db,
        now,
    });
    const expired = await expireApprovedPurchaseRequests({
        db,
        now: new Date(now.getTime() + 73 * 60 * 60 * 1000),
    });

    assert.equal(expired, 1);
    assert.equal(state.request.status, "EXPIRED");
    assert.equal(state.orders.get(state.order.id).status, "CANCELLED");
    assert.equal(state.listing.availableQuantity.toString(), "0.5");
    assert.equal(state.listing.reservedQuantity.toString(), "0");
    assert.equal(state.ledger.length, 0);
});

test("legacy reserved inventory is restored when an approved order expires", async () => {
    const { db, state, now } = makePurchaseDb();
    state.request.status = "APPROVED";
    state.request.inventoryReserved = true;
    state.request.paymentDeadline = new Date(now.getTime() - 1);
    state.listing.availableQuantity = decimal("0");
    state.listing.reservedQuantity = decimal("0.5");
    state.order = {
        id: "00000000-0000-4000-8000-000000000103",
        purchaseRequestId: state.request.id,
        status: "AWAITING_PAYMENT",
    };
    state.orders.set(state.order.id, state.order);

    await expireApprovedPurchaseRequests({ db, now });

    assert.equal(state.request.status, "EXPIRED");
    assert.equal(state.request.inventoryReserved, false);
    assert.equal(state.order.status, "CANCELLED");
    assert.equal(state.listing.availableQuantity.toString(), "0.5");
    assert.equal(state.listing.reservedQuantity.toString(), "0");
});

test("seller rejection and buyer cancellation are non-financial and do not reserve stock", async () => {
    const { db, state, now } = makePurchaseDb();
    const rejected = await rejectPurchaseRequestService({
        requestId: state.request.id,
        userId: "seller-user",
        companyId: "seller-company",
        roles: ["SELLER"],
        reason: "Please submit a current delivery schedule.",
        db,
        now,
    });
    assert.equal(rejected.status, "REJECTED");
    assert.equal(rejected.responseReason, "Please submit a current delivery schedule.");
    assert.equal(state.listing.availableQuantity.toString(), "0.5");
    assert.equal(state.ledger.length, 0);

    state.request.status = "APPROVED";
    state.request.inventoryReserved = false;
    state.order = {
        id: "00000000-0000-4000-8000-000000000105",
        purchaseRequestId: state.request.id,
        status: "AWAITING_PAYMENT",
    };
    state.orders.set(state.order.id, state.order);
    const cancelled = await cancelPurchaseRequestService({
        purchaseRequestId: state.request.id,
        companyId: "buyer-company",
        db,
    });
    assert.equal(cancelled.status, "CANCELLED");
    assert.equal(state.order.status, "CANCELLED");
    assert.equal(state.listing.availableQuantity.toString(), "0.5");
    assert.equal(state.ledger.length, 0);
});

test("buyer delivery confirmation releases escrow to the seller net of the platform fee", async (t) => {
    const previousPlatformId = process.env.PLATFORM_COMPANY_ID;
    process.env.PLATFORM_COMPANY_ID = PLATFORM_COMPANY_ID;
    t.after(() => {
        if (previousPlatformId === undefined) delete process.env.PLATFORM_COMPANY_ID;
        else process.env.PLATFORM_COMPANY_ID = previousPlatformId;
    });
    const { db, state, now } = makePurchaseDb();
    state.platformWallet.lockedBalance = decimal("25.00");
    state.order = {
        id: "00000000-0000-4000-8000-000000000104",
        buyerCompanyId: "buyer-company",
        sellerCompanyId: "seller-company",
        buyerUserId: "buyer-user",
        amount: decimal("25.00"),
        status: "ESCROW",
        shippingStatus: "NOT_STARTED",
        escrowAmount: decimal("25.00"),
        escrowReleaseAt: new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000),
    };

    await updateOrderShipping({
        orderId: state.order.id,
        userId: "seller-user",
        companyId: "seller-company",
        shippingStatus: "PROCESSING",
        db,
        now,
    });
    await updateOrderShipping({
        orderId: state.order.id,
        userId: "seller-user",
        companyId: "seller-company",
        shippingStatus: "SHIPPED",
        carrier: "Local Freight",
        trackingNumber: "BX-1001",
        db,
        now,
    });
    await confirmOrderDelivery({
        orderId: state.order.id,
        userId: "buyer-user",
        companyId: "buyer-company",
        db,
        now,
    });

    assert.equal(state.order.status, "COMPLETED");
    assert.equal(state.order.shippingStatus, "DELIVERED");
    assert.equal(state.order.deliveredAt.getTime(), now.getTime());
    assert.equal(state.order.completedAt.getTime(), now.getTime());
    assert.equal(state.order.escrowAmount.toFixed(2), "0.00");
    assert.equal(state.platformWallet.lockedBalance.toFixed(2), "0.00");
    assert.equal(state.platformWallet.balance.toFixed(2), "2.50");
    assert.deepEqual(
        state.ledger.map(({ type }) => type),
        [WalletTransactionType.ESCROW_RELEASE, WalletTransactionType.ESCROW_RELEASE, WalletTransactionType.PLATFORM_FEE]
    );
    assert.deepEqual(
        state.ledger.map(({ amount }) => amount.toFixed(2)),
        ["25.00", "22.50", "2.50"]
    );
});

test("seller can hand over a buyer-collected order without a processing step", async () => {
    const { db, state, now } = makePurchaseDb();
    state.listing.shippingResponsibility = "BUYER";
    state.order = {
        id: "00000000-0000-4000-8000-000000000107",
        buyerCompanyId: "buyer-company",
        sellerCompanyId: "seller-company",
        buyerUserId: "buyer-user",
        amount: decimal("25.00"),
        status: "ESCROW",
        shippingStatus: "NOT_STARTED",
        escrowAmount: decimal("25.00"),
        escrowReleaseAt: new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000),
    };

    await updateOrderShipping({
        orderId: state.order.id,
        userId: "seller-user",
        companyId: "seller-company",
        shippingStatus: "SHIPPED",
        db,
        now,
    });

    assert.equal(state.order.shippingStatus, "SHIPPED");
    assert.equal(state.order.shippedAt.getTime(), now.getTime());
});

test("notification feed is scoped to the requesting user and validates pagination", async () => {
    const queries = [];
    const db = {
        userNotification: {
            async findMany({ where }) {
                queries.push(where);
                return [{ id: "notification-1", userId: where.userId }];
            },
            async count({ where }) {
                queries.push(where);
                return 1;
            },
        },
    };
    const data = await listNotifications({
        userId: "buyer-user",
        page: "1",
        limit: "10",
        db,
    });

    assert.equal(data.items[0].userId, "buyer-user");
    assert.ok(queries.every((where) => where.userId === "buyer-user"));
    await assert.rejects(
        listNotifications({ userId: "buyer-user", page: "0", db }),
        { status: 400 }
    );
});
