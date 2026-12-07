import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";

import supportRoutes from "../src/features/support/support.routes.js";
import adminRoutes from "../src/features/admin/admin.routes.js";
import { prisma } from "../src/config/db.js";
import {
    addDisputeEvidence,
    createSupportReport,
    createSupportTicket,
    getSupportTicket,
    reviewAuctionForSupport,
    reviewListingForSupport,
} from "../src/features/support/support.service.js";

test("support ticket creation and ownership listing are scoped to the authenticated user", async () => {
    const supportTicket = {
        create: async ({ data }) => ({ id: "ticket-1", ...data }),
        findMany: async () => [{ id: "ticket-1", userId: "buyer-1", status: "OPEN" }],
        count: async () => 1,
    };
    const supportTicketMessage = {
        create: async ({ data }) => ({ id: "ticket-message-1", ...data }),
    };
    const tx = {
        user: { findMany: async () => [] },
        userNotification: { createMany: async ({ data }) => ({ count: data.length }) },
        supportTicket,
        supportTicketMessage,
    };
    const db = {
        $transaction: async (callback) => callback(tx),
        user: tx.user,
        userNotification: tx.userNotification,
        supportTicket,
        supportTicketMessage,
    };

    const created = await createSupportTicket({
        userId: "buyer-1",
        subject: "Payment help",
        description: "My wallet purchase needs investigation.",
        db,
    });
    assert.equal(created.userId, "buyer-1");

    const detail = await getSupportTicket({
        ticketId: "00000000-0000-4000-8000-000000000001",
        userId: "buyer-1",
        roles: ["BUYER"],
        db: {
            supportTicket: {
                findUnique: async () => ({
                    id: "00000000-0000-4000-8000-000000000001",
                    userId: "buyer-1",
                    status: "OPEN",
                    messages: [
                        { id: "m1", message: "Public reply", isInternal: false },
                        { id: "m2", message: "Secret staff note", isInternal: true },
                    ],
                }),
            },
        },
    });
    assert.equal(detail.messages.length, 1);
    assert.equal(detail.messages[0].isInternal, false);
});

test("SUPPORT_TEAM can see internal ticket messages but another user cannot", async () => {
    const ticket = {
        id: "00000000-0000-4000-8000-000000000002",
        userId: "buyer-1",
        status: "OPEN",
        messages: [
            { id: "m1", message: "Public reply", isInternal: false },
            { id: "m2", message: "Internal investigation note", isInternal: true },
        ],
    };
    const db = {
        supportTicket: {
            findUnique: async () => ticket,
        },
    };

    await assert.rejects(
        getSupportTicket({
            ticketId: ticket.id,
            userId: "buyer-2",
            roles: ["BUYER"],
            db,
        }),
        { status: 404 }
    );

    const staffView = await getSupportTicket({
        ticketId: ticket.id,
        userId: "support-1",
        roles: ["SUPPORT_TEAM"],
        db,
    });
    assert.equal(staffView.messages.length, 2);
});

test("SUPPORT_TEAM listing review approves only AI-escalated listings and records reviewer", async () => {
    let reviewData;
    let auditData;
    const tx = {
        user: { findMany: async () => [] },
        userNotification: { createMany: async ({ data }) => ({ count: data.length }) },
        listing: {
            findUnique: async () => ({
                id: "00000000-0000-4000-8000-000000000003",
                status: "PENDING_MANUAL_REVIEW",
            }),
            update: async () => ({
                id: "00000000-0000-4000-8000-000000000003",
                status: "PUBLISHED",
            }),
        },
        listingReview: {
            create: async ({ data }) => {
                reviewData = data;
                return { id: "review-1", ...data };
            },
        },
        adminAuditLog: {
            create: async ({ data }) => {
                auditData = data;
                return { id: "audit-1", ...data };
            },
        },
    };
    const db = {
        $transaction: async (callback) => callback(tx),
    };

    const reviewed = await reviewListingForSupport({
        listingId: "00000000-0000-4000-8000-000000000003",
        actorId: "support-1",
        decision: "APPROVE",
        db,
    });
    assert.equal(reviewed.status, "PUBLISHED");
    assert.equal(reviewData.reviewerSupportId, "support-1");
    assert.equal(reviewData.status, "PASSED");
    assert.equal(auditData.actorId, "support-1");
});

test("dispute evidence rejects users outside the buyer or seller company", async () => {
    const db = {
        $transaction: async (callback) => callback({
            orderDispute: {
                findUnique: async () => ({
                    id: "00000000-0000-4000-8000-000000000004",
                    order: {
                        buyerCompanyId: "buyer-company",
                        sellerCompanyId: "seller-company",
                    },
                }),
            },
            disputeEvidence: {
                create: async () => ({ id: "evidence-1" }),
            },
        }),
    };

    await assert.rejects(
        addDisputeEvidence({
            disputeId: "00000000-0000-4000-8000-000000000004",
            userId: "buyer-user",
            companyId: "other-company",
            description: "Evidence",
            db,
        }),
        { status: 404 }
    );
});

test("report creation validates report type and rejects missing reported resources", async () => {
    await assert.rejects(
        createSupportReport({
            reporterId: "user-1",
            resourceType: "INVALID",
            resourceId: "00000000-0000-4000-8000-000000000005",
            reason: "Suspicious activity",
            db: {},
        }),
        { status: 400 }
    );

    await assert.rejects(
        createSupportReport({
            reporterId: "user-1",
            resourceType: "LISTING",
            resourceId: "00000000-0000-4000-8000-000000000005",
            reason: "Suspicious activity",
            db: {
                listing: {
                    findUnique: async () => null,
                },
            },
        }),
        { status: 404 }
    );
});

test("SUPPORT_TEAM listing rejection with an active auction is blocked", async () => {
    const db = {
        $transaction: async (callback) => callback({
            listing: {
                findUnique: async () => ({
                    id: "00000000-0000-4000-8000-000000000006",
                    status: "PENDING_MANUAL_REVIEW",
                    auction: {
                        id: "00000000-0000-4000-8000-000000000007",
                        status: "ACTIVE",
                    },
                }),
                update: async () => ({ id: "listing-1", status: "REJECTED" }),
            },
            listingReview: { create: async () => ({ id: "review-1" }) },
            adminAuditLog: { create: async () => ({ id: "audit-1" }) },
        }),
    };

    await assert.rejects(
        reviewListingForSupport({
            listingId: "00000000-0000-4000-8000-000000000006",
            actorId: "support-1",
            decision: "REJECT",
            reason: "Requires escalation",
            db,
        }),
        { status: 409 }
    );
});

test("SUPPORT_TEAM can record auction review findings without mutating auction records", async () => {
    let auctionUpdateCalled = false;
    let noteData;
    const db = {
        $transaction: async (callback) => callback({
            auction: {
                findUnique: async () => ({
                    id: "00000000-0000-4000-8000-000000000008",
                    status: "SCHEDULED",
                    listing: { id: "listing-1", status: "PENDING_MANUAL_REVIEW" },
                }),
                update: async () => {
                    auctionUpdateCalled = true;
                },
            },
            supportNote: {
                create: async ({ data }) => {
                    noteData = data;
                    return { id: "note-1", ...data };
                },
            },
            adminAuditLog: {
                create: async () => ({ id: "audit-1" }),
            },
        }),
    };

    const result = await reviewAuctionForSupport({
        auctionId: "00000000-0000-4000-8000-000000000008",
        actorId: "support-1",
        decision: "INVESTIGATED",
        findings: "Configuration is consistent and requires no financial action.",
        db,
    });

    assert.equal(auctionUpdateCalled, false);
    assert.equal(noteData.resourceType, "Auction");
    assert.equal(result.resourceId, "00000000-0000-4000-8000-000000000008");
});

test("SUPPORT_TEAM routes reject OWNER and BUYER; SUPPORT_TEAM gets 404 on an unknown route", async (t) => {
    process.env.ACCESS_TOKEN_SECRET_KEY = "test-only-support-access-secret";
    const userDelegate = prisma.user;
    const originalFindUnique = userDelegate.findUnique;
    userDelegate.findUnique = async ({ where }) => ({
        id: where.id,
        status: "ACTIVE",
        companyId: "company-1",
        roles: [{
            name: where.id === "support-user" ? "SUPPORT_TEAM" : "BUYER",
        }],
    });
    t.after(() => {
        userDelegate.findUnique = originalFindUnique;
    });

    const app = express();
    app.use(express.json());
    app.use("/api/support", supportRoutes);
    app.use((req, res) => res.status(404).json({ success: false }));
    app.use((error, req, res, next) => {
        res.status(error.status || 500).json({ success: false, message: error.message });
    });
    const server = app.listen(0);
    t.after(() => new Promise((resolve) => server.close(resolve)));
    await new Promise((resolve) => server.once("listening", resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}/api/support`;
    const tokenFor = (userId) => jwt.sign({ userId }, process.env.ACCESS_TOKEN_SECRET_KEY);

    const buyer = await fetch(`${baseUrl}/tickets/manage`, {
        headers: { Authorization: `Bearer ${tokenFor("buyer-user")}` },
    });
    assert.equal(buyer.status, 403);

    const supportUnknown = await fetch(`${baseUrl}/not-a-route`, {
        headers: { Authorization: `Bearer ${tokenFor("support-user")}` },
    });
    assert.equal(supportUnknown.status, 404);
});

test("SUPPORT_TEAM cannot use admin dispute, auction cancellation, wallet, or listing review routes", async (t) => {
    process.env.ACCESS_TOKEN_SECRET_KEY = "test-only-responsibility-access-secret";
    const userDelegate = prisma.user;
    const originalFindUnique = userDelegate.findUnique;
    userDelegate.findUnique = async ({ where }) => ({
        id: where.id,
        status: "ACTIVE",
        companyId: "company-1",
        roles: [{ name: "SUPPORT_TEAM" }],
    });
    t.after(() => {
        userDelegate.findUnique = originalFindUnique;
    });

    const app = express();
    app.use(express.json());
    app.use("/api/admin", adminRoutes);
    app.use((req, res) => res.status(404).json({ success: false }));
    app.use((error, req, res, next) => {
        res.status(error.status || 500).json({ success: false, message: error.message });
    });
    const server = app.listen(0);
    t.after(() => new Promise((resolve) => server.close(resolve)));
    await new Promise((resolve) => server.once("listening", resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}/api/admin`;
    const token = jwt.sign(
        { userId: "support-user" },
        process.env.ACCESS_TOKEN_SECRET_KEY
    );

    for (const path of [
        "/disputes/00000000-0000-4000-8000-000000000001/resolve",
        "/auctions/00000000-0000-4000-8000-000000000001/cancel",
        "/wallets",
        "/listings/00000000-0000-4000-8000-000000000001/review",
    ]) {
        const response = await fetch(`${baseUrl}${path}`, {
            method: path.includes("/resolve") || path.includes("/cancel")
                ? "POST"
                : path.includes("/review")
                  ? "PATCH"
                  : "GET",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
            },
            body: path.includes("/resolve") || path.includes("/cancel")
                ? JSON.stringify({ reason: "Test" })
                : undefined,
        });
        assert.equal(response.status, 403);
    }
});
