import assert from "node:assert/strict";
import { test } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../src/config/db.js";
import coinPurchaseRoutes from "../src/features/payment/coinPurchase/coin.purchase.routes.js";
import { loadUserProfileSummary } from "../src/features/users/profile.summary.helper.js";

process.env.ACCESS_TOKEN_SECRET_KEY = process.env.ACCESS_TOKEN_SECRET_KEY || "test-access-secret";

function signToken(roles) {
    return jwt.sign(
        { userId: "user-1", companyId: "company-1", roles },
        process.env.ACCESS_TOKEN_SECRET_KEY,
        { expiresIn: "15m" }
    );
}

async function callRouter(app, path, token) {
    const server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const port = server.address().port;
    try {
        const res = await fetch(`http://127.0.0.1:${port}${path}`, {
            headers: { Authorization: `Bearer ${token}` },
        });
        const body = await res.json().catch(() => ({}));
        return { status: res.status, body };
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
}

test("coin purchase wallet restricts SELLER role and allows BUYER, ADMIN, and OWNER", async (t) => {
    const origFindUniqueUser = prisma.user.findUnique;
    const origFindUniqueWallet = prisma.wallet.findUnique;
    const origCoinPurchases = prisma.coinPurchase.findMany;
    const origWalletTxs = prisma.walletTransaction.findMany;

    let mockDbRoles = ["BUYER"];
    prisma.user.findUnique = async () => ({
        id: "user-1",
        name: "Test User",
        email: "user@test.com",
        phone: "01000000000",
        status: "ACTIVE",
        companyId: "company-1",
        roles: mockDbRoles.map((name) => ({ name })),
        company: {
            id: "company-1",
            name: "Test Co",
            country: "Egypt",
            city: "Cairo",
            street: "10 Industrial Rd",
            isPlatformAccount: false,
        },
    });
    prisma.wallet.findUnique = async () => ({ balance: "500.00", lockedBalance: "0.00", updatedAt: new Date() });
    prisma.coinPurchase.findMany = async () => [];
    prisma.walletTransaction.findMany = async () => [];
    t.after(() => {
        prisma.user.findUnique = origFindUniqueUser;
        prisma.wallet.findUnique = origFindUniqueWallet;
        prisma.coinPurchase.findMany = origCoinPurchases;
        prisma.walletTransaction.findMany = origWalletTxs;
    });

    const app = express();
    app.use("/api/coin-purchases", coinPurchaseRoutes);
    app.use((err, req, res, _next) => {
        res.status(err.status || err.statusCode || 500).json({ message: err.message });
    });

    mockDbRoles = ["SELLER"];
    const sellerRes = await callRouter(app, "/api/coin-purchases/wallet", signToken(["SELLER"]));
    assert.equal(sellerRes.status, 403);

    for (const allowedRoles of [["BUYER"], ["ADMIN"], ["OWNER"], ["SELLER", "BUYER"]]) {
        mockDbRoles = allowedRoles;
        const res = await callRouter(app, "/api/coin-purchases/wallet", signToken(allowedRoles));
        assert.equal(res.status, 200);
        assert.equal(res.body?.data?.availableBalance, "500.00");
    }
});

test("profile summary queries company purchases for OWNER, ADMIN, and BUYER but not SELLER only", async (t) => {
    const origListingFindMany = prisma.listing.findMany;
    const origListingCount = prisma.listing.count;
    const origAuctionFindMany = prisma.auction.findMany;
    const origBidFindMany = prisma.bid.findMany;
    const origPurchaseRequestFindMany = prisma.purchaseRequest.findMany;
    const origOrderFindMany = prisma.order.findMany;
    const origOrderAgg = prisma.order.aggregate;
    const origUserFindMany = prisma.user.findMany;

    const capturedOrderWhere = [];
    prisma.listing.findMany = async () => [];
    prisma.listing.count = async () => 0;
    prisma.auction.findMany = async () => [];
    prisma.bid.findMany = async () => [];
    prisma.purchaseRequest.findMany = async () => [];
    prisma.order.findMany = async ({ where }) => {
        capturedOrderWhere.push(where);
        return [];
    };
    prisma.order.aggregate = async () => ({ _count: { id: 0 }, _sum: { amount: 0 } });
    prisma.user.findMany = async () => [];
    t.after(() => {
        prisma.listing.findMany = origListingFindMany;
        prisma.listing.count = origListingCount;
        prisma.auction.findMany = origAuctionFindMany;
        prisma.bid.findMany = origBidFindMany;
        prisma.purchaseRequest.findMany = origPurchaseRequestFindMany;
        prisma.order.findMany = origOrderFindMany;
        prisma.order.aggregate = origOrderAgg;
        prisma.user.findMany = origUserFindMany;
    });

    await loadUserProfileSummary({ userId: "u1", companyId: "c1", roles: ["OWNER"] });
    await loadUserProfileSummary({ userId: "u2", companyId: "c1", roles: ["ADMIN"] });
    await loadUserProfileSummary({ userId: "u3", companyId: "c1", roles: ["BUYER"] });
    await loadUserProfileSummary({ userId: "u4", companyId: "c1", roles: ["SELLER"] });

    const purchaseQueries = capturedOrderWhere.filter((w) => Array.isArray(w?.OR));
    assert.equal(purchaseQueries.length, 4);
    assert.equal(purchaseQueries[0].OR.some((clause) => clause.buyerCompanyId === "c1"), true);
    assert.equal(purchaseQueries[1].OR.some((clause) => clause.buyerCompanyId === "c1"), true);
    assert.equal(purchaseQueries[2].OR.some((clause) => clause.buyerCompanyId === "c1"), true);
    assert.equal(purchaseQueries[3].OR.some((clause) => clause.buyerCompanyId === "c1"), false);
});
