import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../src/config/db.js";
import {
    createCoinPurchaseService,
    getCoinPurchaseStatusService,
    parseAmountEgp,
} from "../src/features/payment/coinPurchase/coin.purchase.service.js";
import coinPurchaseRoutes from "../src/features/payment/coinPurchase/coin.purchase.routes.js";
import { createPaymobIntention } from "../src/features/payment/paymob/paymob.service.js";
import createMockPaymentRouter from "../src/features/payment/mock/mock.payment.routes.js";
import { simulateMockPaymentService } from "../src/features/payment/mock/mock.payment.service.js";
import {
    calculatePaymobHmac,
    processPaymobWebhook,
    verifyPaymobHmac,
} from "../src/features/payment/paymob/paymob.webhook.service.js";

const TEST_HMAC_SECRET = "test-only-hmac-key";
const TEST_PURCHASE_ID = "purchase-1";
const MOCK_PURCHASE_ID = "a0b7c8d9-0123-4567-89ab-cdef01234567";
const TEST_PLATFORM_ID = "b1c2d3e4-0123-4567-89ab-cdef01234567";

const makeTransaction = (overrides = {}) => ({
    id: 7001,
    pending: false,
    amount_cents: 25_000,
    created_at: "2026-11-29T08:00:00.000Z",
    currency: "EGP",
    error_occured: false,
    has_parent_transaction: false,
    integration_id: 6081714,
    is_3d_secure: true,
    is_auth: false,
    is_capture: false,
    is_refunded: false,
    is_standalone_payment: true,
    is_voided: false,
    order: {
        id: 9001,
        currency: "EGP",
        paid_amount_cents: 25_000,
    },
    owner: 123,
    source_data: {
        pan: "2346",
        sub_type: "MasterCard",
        type: "card",
    },
    success: true,
    ...overrides,
});

const signPayload = (transaction) => calculatePaymobHmac(transaction, TEST_HMAC_SECRET);

const toMinorUnits = (value) => {
    const [whole, fraction = ""] = String(value).split(".");
    return (BigInt(whole) * 100n) + BigInt(fraction.padEnd(2, "0"));
};

const formatMinorUnits = (value) => {
    const whole = value / 100n;
    const fraction = String(value % 100n).padStart(2, "0");
    return `${whole}.${fraction}`;
};

const makeFakeDb = () => {
    const state = {
        purchase: {
            id: TEST_PURCHASE_ID,
            companyId: "company-1",
            purchasedById: "user-1",
            amountEgp: "250.00",
            spxAmount: "250.00",
            paymentProvider: "PAYMOB",
            providerOrderId: "9001",
            status: "PENDING",
            providerTransactionId: null,
        },
        wallet: null,
        platformWallet: {
            id: "platform-wallet-1",
            companyId: TEST_PLATFORM_ID,
            balanceMinor: 0n,
            lockedBalanceMinor: 0n,
        },
        transactions: [],
        transactionQueue: Promise.resolve(),
    };

    const db = {
        coinPurchase: {
            async findUnique({ where }) {
                if (where.providerOrderId) {
                    return state.purchase.providerOrderId === where.providerOrderId
                        ? { ...state.purchase }
                        : null;
                }

                return state.purchase.id === where.id ? { ...state.purchase } : null;
            },
            async updateMany({ where, data }) {
                if (
                    state.purchase.id !== where.id ||
                    state.purchase.status !== where.status ||
                    (where.providerTransactionId === null &&
                        state.purchase.providerTransactionId !== null)
                ) {
                    return { count: 0 };
                }

                Object.assign(state.purchase, data);
                return { count: 1 };
            },
            async update({ where, data }) {
                if (state.purchase.id !== where.id) {
                    throw new Error("purchase not found");
                }
                Object.assign(state.purchase, data);
                return { ...state.purchase };
            },
        },
        company: {
            async findUnique({ where }) {
                if (where.id === TEST_PLATFORM_ID) {
                    return {
                        id: TEST_PLATFORM_ID,
                        isPlatformAccount: true,
                        wallet: {
                            id: state.platformWallet.id,
                            companyId: TEST_PLATFORM_ID,
                            balance: formatMinorUnits(state.platformWallet.balanceMinor),
                            lockedBalance: formatMinorUnits(state.platformWallet.lockedBalanceMinor),
                        },
                        users: [],
                    };
                }
                return where.id === "company-1"
                    ? { id: "company-1", isPlatformAccount: false }
                    : null;
            },
        },
        wallet: {
            findRecord(where) {
                if (where.id) {
                    return [state.wallet, state.platformWallet]
                        .find((wallet) => wallet?.id === where.id) || null;
                }
                if (where.companyId === TEST_PLATFORM_ID) return state.platformWallet;
                if (where.companyId === "company-1") return state.wallet;
                return null;
            },
            toPrismaWallet(wallet) {
                return wallet
                    ? {
                        id: wallet.id,
                        companyId: wallet.companyId,
                        balance: formatMinorUnits(wallet.balanceMinor),
                        lockedBalance: formatMinorUnits(wallet.lockedBalanceMinor || 0n),
                    }
                    : null;
            },
            async findUnique({ where }) {
                return this.toPrismaWallet(this.findRecord(where));
            },
            async create({ data }) {
                state.wallet = {
                    id: "wallet-1",
                    companyId: data.companyId,
                    balanceMinor: toMinorUnits(data.balance),
                    lockedBalanceMinor: 0n,
                };
                return this.toPrismaWallet(state.wallet);
            },
            async update({ where, data }) {
                const wallet = this.findRecord(where);
                if (!wallet) throw new Error("wallet not found");
                if (data.balance?.increment !== undefined) {
                    wallet.balanceMinor += toMinorUnits(data.balance.increment);
                }
                if (data.balance?.decrement !== undefined) {
                    wallet.balanceMinor -= toMinorUnits(data.balance.decrement);
                }
                if (data.lockedBalance?.increment !== undefined) {
                    wallet.lockedBalanceMinor += toMinorUnits(data.lockedBalance.increment);
                }
                if (data.lockedBalance?.decrement !== undefined) {
                    wallet.lockedBalanceMinor -= toMinorUnits(data.lockedBalance.decrement);
                }
                return this.toPrismaWallet(wallet);
            },
            async updateMany({ where, data }) {
                const wallet = this.findRecord(where);
                if (!wallet) return { count: 0 };
                if (
                    where.balance?.gte !== undefined &&
                    wallet.balanceMinor < toMinorUnits(where.balance.gte)
                ) return { count: 0 };
                if (
                    where.lockedBalance?.gte !== undefined &&
                    wallet.lockedBalanceMinor < toMinorUnits(where.lockedBalance.gte)
                ) return { count: 0 };
                await this.update({ where: { id: wallet.id }, data });
                return { count: 1 };
            },
        },
        user: {
            async findMany() {
                return [];
            },
        },
        adminNotification: {
            async createMany() {
                return { count: 0 };
            },
        },
        walletTransaction: {
            async create({ data }) {
                if (state.transactions.some(
                    (transaction) => transaction.idempotencyKey === data.idempotencyKey
                )) {
                    throw new Error("duplicate idempotency key");
                }

                state.transactions.push(data);
                return data;
            },
        },
        async $transaction(callback) {
            const previous = state.transactionQueue;
            let release;
            state.transactionQueue = new Promise((resolve) => {
                release = resolve;
            });

            await previous;
            try {
                return await callback(db);
            } finally {
                release();
            }
        },
        state,
    };

    return db;
};

const makeMockPaymentDb = ({ purchaseId = MOCK_PURCHASE_ID, purchasedById = "user-1" } = {}) => {
    const db = makeFakeDb();
    db.state.purchase.id = purchaseId;
    db.state.purchase.purchasedById = purchasedById;
    db.state.purchase.paymentProvider = "MOCK";
    db.user = {
        async findUnique({ where }) {
            if (where.id !== "user-1" && where.id !== "user-2") {
                return null;
            }

            return {
                id: where.id,
                name: "Test Buyer",
                email: "buyer@example.test",
                phone: "201000000001",
                status: "ACTIVE",
                companyId: "company-1",
                roles: [{ name: "BUYER" }],
                company: {
                    id: "company-1",
                    name: "Test Company",
                    country: "Egypt",
                    city: "Cairo",
                    street: "Test Street",
                },
            };
        },
        async findMany() {
            return [];
        },
    };
    return db;
};

let httpAuthRoles = ["BUYER"];

const startTestServer = async (app) => {
    const server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const originalFindUnique = prisma.user.findUnique;
    prisma.user.findUnique = async ({ where }) => ({
        id: where.id,
        status: "ACTIVE",
        companyId: "company-1",
        roles: httpAuthRoles.map((name) => ({ name })),
    });
    return {
        url: `http://127.0.0.1:${server.address().port}`,
        close: async () => {
            await new Promise((resolve) => server.close(resolve));
            prisma.user.findUnique = originalFindUnique;
        },
    };
};

const MOCK_ENV = {
    NODE_ENV: "development",
    PAYMENT_MODE: "MOCK",
    PLATFORM_COMPANY_ID: TEST_PLATFORM_ID,
};

test("amount parsing uses exact piasters and enforces the purchase limits", () => {
    assert.deepEqual(parseAmountEgp("10.05"), {
        piasters: 1005,
        amountEgp: "10.05",
    });
    assert.equal(parseAmountEgp("100000").piasters, 10_000_000);
    assert.throws(() => parseAmountEgp("9.99"), { status: 400 });
    assert.throws(() => parseAmountEgp("100000.01"), { status: 400 });
    assert.throws(() => parseAmountEgp("10.001"), { status: 400 });
});

test("Paymob Intention API receives piasters and returns only the checkout URL and references", async () => {
    let requestUrl;
    let requestOptions;
    const intention = await createPaymobIntention({
        purchase: { id: TEST_PURCHASE_ID, amountPiasters: 25_000 },
        user: {
            name: "Test Buyer",
            email: "buyer@example.test",
            phone: "201000000001",
        },
        company: {
            country: "Egypt",
            city: "Cairo",
            street: "Test Street",
        },
        env: {
            PAYMOB_BASE_URL: "https://accept.paymob.com",
            PAYMOB_SECRET_KEY: "egy_sk_test_dummy",
            PAYMOB_PUBLIC_KEY: "egy_pk_test_dummy",
            PAYMOB_HMAC_SECRET: TEST_HMAC_SECRET,
            PAYMOB_CARD_INTEGRATION_ID: "6081714",
            PAYMOB_NOTIFICATION_URL: "https://api.example.test/api/payments/paymob/webhook",
        },
        fetchImpl: async (url, options) => {
            requestUrl = url;
            requestOptions = options;
            return {
                ok: true,
                async json() {
                    return {
                        id: "pi_test_1",
                        intention_order_id: 9001,
                        client_secret: "checkout-client-secret",
                    };
                },
            };
        },
    });

    assert.equal(requestUrl, "https://accept.paymob.com/v1/intention/");
    assert.equal(requestOptions.headers.Authorization, "Token egy_sk_test_dummy");
    const body = JSON.parse(requestOptions.body);
    assert.equal(body.amount, 25_000);
    assert.equal(body.currency, "EGP");
    assert.deepEqual(body.payment_methods, [6_081_714]);
    assert.equal(body.items[0].amount, 25_000);
    assert.equal(body.billing_data.country, "EG");
    assert.equal(body.notification_url, "https://api.example.test/api/payments/paymob/webhook");
    assert.equal(body.redirection_url, undefined);
    assert.deepEqual(Object.keys(body).sort(), [
        "amount",
        "billing_data",
        "currency",
        "expiration",
        "extras",
        "items",
        "notification_url",
        "payment_methods",
        "special_reference",
    ]);
    assert.equal(intention.providerPaymentId, "pi_test_1");
    assert.equal(intention.providerOrderId, "9001");
    const checkoutUrl = new URL(intention.checkoutUrl);
    assert.equal(checkoutUrl.origin, "https://eg.checkout.paymob.com");
    assert.equal(checkoutUrl.pathname, "/");
    assert.equal(checkoutUrl.searchParams.get("publicKey"), "egy_pk_test_dummy");
    assert.equal(checkoutUrl.searchParams.get("clientSecret"), "checkout-client-secret");
    assert.doesNotMatch(intention.checkoutUrl, /egy_sk_test_dummy/);
});

test("missing Paymob configuration fails before making a provider request", async () => {
    let requestMade = false;

    await assert.rejects(
        createPaymobIntention({
            purchase: { id: TEST_PURCHASE_ID, amountPiasters: 1000 },
            user: { name: "Test Buyer", email: "buyer@example.test", phone: "201000000001" },
            company: { country: "Egypt", city: "Cairo", street: "Test Street" },
            env: {},
            fetchImpl: async () => {
                requestMade = true;
                throw new Error("must not be called");
            },
        }),
        { status: 503 }
    );

    assert.equal(requestMade, false);
});

test("live Paymob keys are rejected in Test Mode", async () => {
    let requestMade = false;

    await assert.rejects(
        createPaymobIntention({
            purchase: { id: TEST_PURCHASE_ID, amountPiasters: 1000 },
            user: { name: "Test Buyer", email: "buyer@example.test", phone: "201000000001" },
            company: { country: "Egypt", city: "Cairo", street: "Test Street" },
            env: {
                PAYMOB_SECRET_KEY: "egy_sk_live_do_not_use",
                PAYMOB_PUBLIC_KEY: "egy_pk_live_do_not_use",
                PAYMOB_HMAC_SECRET: TEST_HMAC_SECRET,
                PAYMOB_CARD_INTEGRATION_ID: "6081714",
                PAYMOB_NOTIFICATION_URL: "https://api.example.test/api/payments/paymob/webhook",
            },
            fetchImpl: async () => {
                requestMade = true;
            },
        }),
        { status: 503 }
    );

    assert.equal(requestMade, false);
});

test("transaction HMAC verification uses the signed transaction fields", () => {
    const transaction = makeTransaction();
    const signature = signPayload(transaction);
    const expectedMessage = [
        "25000",
        "2026-11-29T08:00:00.000Z",
        "EGP",
        "false",
        "false",
        "7001",
        "6081714",
        "true",
        "false",
        "false",
        "false",
        "true",
        "false",
        "9001",
        "123",
        "false",
        "2346",
        "MasterCard",
        "card",
        "true",
    ].join("");
    const expectedSignature = createHmac("sha512", TEST_HMAC_SECRET)
        .update(expectedMessage)
        .digest("hex");

    assert.equal(signature, expectedSignature);
    assert.equal(verifyPaymobHmac(transaction, signature, TEST_HMAC_SECRET), true);
    assert.equal(verifyPaymobHmac(transaction, "0".repeat(128), TEST_HMAC_SECRET), false);
    assert.equal(
        verifyPaymobHmac(
            { ...transaction, amount_cents: transaction.amount_cents + 1 },
            signature,
            TEST_HMAC_SECRET
        ),
        false
    );
});

test("a successful Paymob callback credits the company wallet and ledger once", async () => {
    const db = makeFakeDb();
    const transaction = makeTransaction();
    const config = {
        PAYMOB_HMAC_SECRET: TEST_HMAC_SECRET,
        PAYMOB_CARD_INTEGRATION_ID: "6081714",
        PLATFORM_COMPANY_ID: TEST_PLATFORM_ID,
    };

    const result = await processPaymobWebhook({
        payload: { type: "TRANSACTION", obj: transaction },
        receivedHmac: signPayload(transaction),
        db,
        env: config,
    });

    assert.deepEqual(result, { processed: true, duplicate: false, status: "PAID" });
    assert.equal(db.state.purchase.status, "PAID");
    assert.equal(db.state.wallet.balanceMinor, 25_000n);
    assert.equal(db.state.transactions.length, 1);
    assert.equal(db.state.transactions[0].type, "PURCHASE_CREDIT");
    assert.equal(db.state.transactions[0].balanceAfter, "250.00");
});

test("invalid HMAC, wrong currency, and mismatched paid amount cannot credit a wallet", async () => {
    const db = makeFakeDb();
    const config = {
        PAYMOB_HMAC_SECRET: TEST_HMAC_SECRET,
        PAYMOB_CARD_INTEGRATION_ID: "6081714",
        PLATFORM_COMPANY_ID: TEST_PLATFORM_ID,
    };
    const transaction = makeTransaction();

    await assert.rejects(
        processPaymobWebhook({
            payload: { type: "TRANSACTION", obj: transaction },
            receivedHmac: "0".repeat(128),
            db,
            env: config,
        }),
        { status: 401 }
    );

    const wrongCurrency = makeTransaction({ currency: "USD" });
    await assert.rejects(
        processPaymobWebhook({
            payload: { type: "TRANSACTION", obj: wrongCurrency },
            receivedHmac: signPayload(wrongCurrency),
            db,
            env: config,
        }),
        { status: 400 }
    );

    const wrongAmount = makeTransaction({
        order: { id: 9001, currency: "EGP", paid_amount_cents: 24_999 },
    });
    await assert.rejects(
        processPaymobWebhook({
            payload: { type: "TRANSACTION", obj: wrongAmount },
            receivedHmac: signPayload(wrongAmount),
            db,
            env: config,
        }),
        { status: 400 }
    );

    assert.equal(db.state.purchase.status, "PENDING");
    assert.equal(db.state.wallet, null);
    assert.equal(db.state.transactions.length, 0);
});

test("failed callback marks the purchase failed without wallet credit", async () => {
    const db = makeFakeDb();
    const transaction = makeTransaction({
        success: false,
        error_occured: true,
        order: { id: 9001, currency: "EGP", paid_amount_cents: 0 },
    });

    const result = await processPaymobWebhook({
        payload: { type: "TRANSACTION", obj: transaction },
        receivedHmac: signPayload(transaction),
        db,
        env: {
            PAYMOB_HMAC_SECRET: TEST_HMAC_SECRET,
            PAYMOB_CARD_INTEGRATION_ID: "6081714",
            PLATFORM_COMPANY_ID: TEST_PLATFORM_ID,
        },
    });

    assert.deepEqual(result, { processed: true, duplicate: false, status: "FAILED" });
    assert.equal(db.state.purchase.failureReason, "PAYMENT_FAILED");
    assert.equal(db.state.wallet, null);
    assert.equal(db.state.transactions.length, 0);
});

test("duplicate and concurrent callback delivery credits once", async () => {
    const db = makeFakeDb();
    const transaction = makeTransaction();
    const callback = () => processPaymobWebhook({
        payload: { type: "TRANSACTION", obj: transaction },
        receivedHmac: signPayload(transaction),
        db,
        env: {
            PAYMOB_HMAC_SECRET: TEST_HMAC_SECRET,
            PAYMOB_CARD_INTEGRATION_ID: "6081714",
            PLATFORM_COMPANY_ID: TEST_PLATFORM_ID,
        },
    });

    const results = await Promise.all([callback(), callback()]);

    assert.equal(results.filter((result) => result.processed).length, 1);
    assert.equal(results.filter((result) => result.duplicate).length, 1);
    assert.equal(db.state.wallet.balanceMinor, 25_000n);
    assert.equal(db.state.transactions.length, 1);
});

test("purchase creation denies unauthorized company roles and fails missing billing membership", async () => {
    let purchaseCreated = false;
    const unauthorizedDb = {
        user: {
            async findUnique() {
                return {
                    id: "user-1",
                    status: "ACTIVE",
                    companyId: "company-1",
                    company: { id: "company-1" },
                    roles: [{ name: "SUPPORT_TEAM" }],
                };
            },
            async findMany() {
                return [];
            },
        },
        coinPurchase: {
            async create() {
                purchaseCreated = true;
            },
        },
    };

    await assert.rejects(
        createCoinPurchaseService({
            amountEgp: "250.00",
            userId: "user-1",
            db: unauthorizedDb,
        }),
        { status: 403 }
    );
    assert.equal(purchaseCreated, false);

    const noCompanyDb = {
        user: {
            async findUnique() {
                return {
                    id: "user-1",
                    status: "ACTIVE",
                    companyId: null,
                    company: null,
                    roles: [{ name: "BUYER" }],
                };
            },
            async findMany() {
                return [];
            },
        },
    };

    await assert.rejects(
        createCoinPurchaseService({
            amountEgp: "250.00",
            userId: "user-1",
            db: noCompanyDb,
        }),
        { status: 403 }
    );
});

test("Paymob intention failure marks the pending purchase failed and does not return checkout", async () => {
    let purchaseStatus;
    const db = {
        user: {
            async findUnique() {
                return {
                    id: "user-1",
                    name: "Test Buyer",
                    email: "buyer@example.test",
                    phone: "201000000001",
                    status: "ACTIVE",
                    companyId: "company-1",
                    company: {
                        id: "company-1",
                        country: "Egypt",
                        city: "Cairo",
                        street: "Test Street",
                    },
                    roles: [{ name: "BUYER" }],
                };
            },
            async findMany() {
                return [];
            },
        },
        coinPurchase: {
            async create({ data }) {
                return {
                    id: TEST_PURCHASE_ID,
                    amountEgp: data.amountEgp,
                    spxAmount: data.spxAmount,
                };
            },
            async update({ data }) {
                purchaseStatus = data.status;
            },
        },
        adminNotification: {
            async createMany() {
                return { count: 0 };
            },
        },
        async $transaction(callback) {
            return callback(db);
        },
    };

    await assert.rejects(
        createCoinPurchaseService({
            amountEgp: "250.00",
            userId: "user-1",
            db,
            env: { NODE_ENV: "test", PAYMENT_MODE: "PAYMOB" },
            createIntention: async () => {
                throw Object.assign(new Error("provider unavailable"), { status: 502 });
            },
        }),
        { status: 502 }
    );

    assert.equal(purchaseStatus, "FAILED");
});

test("mock-mode purchase creation skips Paymob and returns its local confirmation URL", async () => {
    let paymentProvider;
    const db = {
        user: {
            async findUnique() {
                return {
                    id: "user-1",
                    name: "Test Buyer",
                    email: "buyer@example.test",
                    phone: "201000000001",
                    status: "ACTIVE",
                    companyId: "company-1",
                    company: {
                        id: "company-1",
                        country: "Egypt",
                        city: "Cairo",
                        street: "Test Street",
                    },
                    roles: [{ name: "BUYER" }],
                };
            },
        },
        coinPurchase: {
            async create({ data }) {
                paymentProvider = data.paymentProvider;
                return {
                    id: TEST_PURCHASE_ID,
                    amountEgp: data.amountEgp,
                    spxAmount: data.spxAmount,
                };
            },
        },
    };

    const purchase = await createCoinPurchaseService({
        amountEgp: "250.00",
        userId: "user-1",
        db,
        env: MOCK_ENV,
        createIntention: async () => {
            throw new Error("Paymob must not be called in mock mode");
        },
    });

    assert.equal(paymentProvider, "MOCK");
    assert.equal(purchase.paymentMode, "MOCK");
    assert.equal(purchase.mockPaymentUrl, `/api/mock-payments/${TEST_PURCHASE_ID}`);
    assert.equal(purchase.spxAmount, "250.00");
});

test("mock success credits the stored BAME amount and writes one ledger entry", async () => {
    const db = makeMockPaymentDb();

    const result = await simulateMockPaymentService({
        purchaseId: MOCK_PURCHASE_ID,
        outcome: "success",
        userId: "user-1",
        db,
        env: MOCK_ENV,
    });

    assert.deepEqual(result, { processed: true, duplicate: false, status: "PAID" });
    assert.equal(db.state.purchase.status, "PAID");
    assert.equal(db.state.wallet.balanceMinor, 25_000n);
    assert.equal(db.state.transactions.length, 1);
    assert.equal(String(db.state.transactions[0].amount), "250");
    assert.equal(db.state.transactions[0].balanceAfter, "250.00");
    assert.equal(db.state.transactions[0].type, "PURCHASE_CREDIT");
    assert.equal(db.state.transactions[0].coinPurchaseId, MOCK_PURCHASE_ID);
});

test("mock failure marks the purchase failed without crediting its wallet", async () => {
    const db = makeMockPaymentDb();

    const result = await simulateMockPaymentService({
        purchaseId: MOCK_PURCHASE_ID,
        outcome: "failure",
        userId: "user-1",
        db,
        env: MOCK_ENV,
    });

    assert.deepEqual(result, { processed: true, duplicate: false, status: "FAILED" });
    assert.equal(db.state.purchase.status, "FAILED");
    assert.equal(db.state.purchase.failureReason, "MOCK_PAYMENT_FAILED");
    assert.equal(db.state.wallet, null);
    assert.equal(db.state.transactions.length, 0);
});

test("repeated mock success is idempotent and only creates one wallet credit", async () => {
    const db = makeMockPaymentDb();
    const confirmation = {
        purchaseId: MOCK_PURCHASE_ID,
        outcome: "success",
        userId: "user-1",
        db,
        env: MOCK_ENV,
    };

    const results = await Promise.all([
        simulateMockPaymentService(confirmation),
        simulateMockPaymentService(confirmation),
    ]);

    assert.equal(results.filter((result) => result.processed).length, 1);
    assert.equal(results.filter((result) => result.duplicate).length, 1);
    assert.equal(db.state.purchase.status, "PAID");
    assert.equal(db.state.wallet.balanceMinor, 25_000n);
    assert.equal(db.state.transactions.length, 1);
});

test("mock payment rejects malformed, missing, and another user's purchase", async () => {
    const db = makeMockPaymentDb();

    await assert.rejects(
        simulateMockPaymentService({
            purchaseId: "not-a-uuid",
            outcome: "success",
            userId: "user-1",
            db,
            env: MOCK_ENV,
        }),
        { status: 400 }
    );

    await assert.rejects(
        simulateMockPaymentService({
            purchaseId: "b0b7c8d9-0123-4567-89ab-cdef01234567",
            outcome: "success",
            userId: "user-1",
            db,
            env: MOCK_ENV,
        }),
        { status: 404 }
    );

    await assert.rejects(
        simulateMockPaymentService({
            purchaseId: MOCK_PURCHASE_ID,
            outcome: "success",
            userId: "user-2",
            db,
            env: MOCK_ENV,
        }),
        { status: 404 }
    );

    assert.equal(db.state.wallet, null);
    assert.equal(db.state.transactions.length, 0);
});

test("mock endpoint requires authentication and rejects caller-supplied credit amounts", async (t) => {
    process.env.ACCESS_TOKEN_SECRET_KEY = "test-only-access-token-secret";
    const userDelegate = prisma.user;
    const originalFindUnique = userDelegate.findUnique;
    userDelegate.findUnique = async ({ where }) => ({
        id: where.id,
        status: "ACTIVE",
        companyId: "company-1",
        roles: [{ name: where.id === "support-user" ? "SUPPORT_TEAM" : "BUYER" }],
    });
    t.after(() => {
        userDelegate.findUnique = originalFindUnique;
    });
    const db = makeMockPaymentDb();
    const app = express();
    app.use(express.json());
    app.use("/api/mock-payments", createMockPaymentRouter({ env: MOCK_ENV, db }));
    app.use((error, req, res, next) => {
        res.status(error.status || 500).json({ success: false, message: error.message });
    });

    const server = await startTestServer(app);
    t.after(server.close);
    const endpoint = `${server.url}/api/mock-payments/${MOCK_PURCHASE_ID}`;

    const unauthenticated = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outcome: "success" }),
    });
    assert.equal(unauthenticated.status, 401);

    const unauthorizedToken = jwt.sign(
        { userId: "support-user", roles: ["SUPPORT_TEAM"] },
        process.env.ACCESS_TOKEN_SECRET_KEY
    );
    const unauthorized = await fetch(endpoint, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${unauthorizedToken}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({ outcome: "success" }),
    });
    assert.equal(unauthorized.status, 403);

    const buyerToken = jwt.sign(
        { userId: "buyer-user", roles: ["BUYER"] },
        process.env.ACCESS_TOKEN_SECRET_KEY
    );
    const arbitraryAmount = await fetch(endpoint, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${buyerToken}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({ outcome: "success", amount: 999_999 }),
    });
    assert.equal(arbitraryAmount.status, 400);
    assert.equal(db.state.wallet, null);
    assert.equal(db.state.transactions.length, 0);
});

test("mock endpoint returns 404 outside development MOCK mode, before authentication", async (t) => {
    await assert.rejects(
        simulateMockPaymentService({
            purchaseId: MOCK_PURCHASE_ID,
            outcome: "success",
            userId: "user-1",
            env: { NODE_ENV: "production", PAYMENT_MODE: "MOCK" },
        }),
        { status: 404 }
    );

    const app = express();
    app.use(
        "/api/mock-payments",
        createMockPaymentRouter({ env: { NODE_ENV: "production", PAYMENT_MODE: "MOCK" } })
    );

    const server = await startTestServer(app);
    t.after(server.close);
    const response = await fetch(`${server.url}/api/mock-payments/${MOCK_PURCHASE_ID}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outcome: "success" }),
    });

    assert.equal(response.status, 404);
});

test("purchase status is scoped to the authenticated user's company", async () => {
    let whereClause;
    const db = {
        user: {
            async findUnique() {
                return {
                    id: "user-1",
                    status: "ACTIVE",
                    companyId: "company-1",
                    company: { id: "company-1" },
                    roles: [{ name: "BUYER" }],
                };
            },
        },
        coinPurchase: {
            async findFirst({ where }) {
                whereClause = where;
                return null;
            },
        },
    };

    await assert.rejects(
        getCoinPurchaseStatusService({
            purchaseId: "purchase-from-another-company",
            userId: "user-1",
            db,
        }),
        { status: 404 }
    );
    assert.equal(whereClause.companyId, "company-1");
});

test("HTTP purchase route requires access tokens and rejects invalid amounts", async (t) => {
    process.env.ACCESS_TOKEN_SECRET_KEY = "test-only-access-token-secret";
    const userDelegate = prisma.user;
    const originalFindUnique = userDelegate.findUnique;
    userDelegate.findUnique = async ({ where }) => ({
        id: where.id,
        status: "ACTIVE",
        companyId: "company-1",
        roles: [{ name: "BUYER" }],
    });
    t.after(() => {
        userDelegate.findUnique = originalFindUnique;
    });

    const app = express();
    app.use(express.json());
    app.use("/api/coin-purchases", coinPurchaseRoutes);
    app.use((error, req, res, next) => {
        res.status(error.status || 500).json({ success: false, message: error.message });
    });

    const server = app.listen(0);
    t.after(() => new Promise((resolve) => server.close(resolve)));
    await new Promise((resolve) => server.once("listening", resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}/api/coin-purchases`;

    const unauthenticated = await fetch(baseUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountEgp: "250.00" }),
    });
    assert.equal(unauthenticated.status, 401);

    const token = jwt.sign(
        { userId: "user-1", roles: ["BUYER"] },
        process.env.ACCESS_TOKEN_SECRET_KEY
    );
    const invalidAmount = await fetch(baseUrl, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({ amountEgp: "9.99" }),
    });
    assert.equal(invalidAmount.status, 400);
});
