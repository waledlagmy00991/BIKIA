import assert from "node:assert/strict";
import { test } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../src/config/db.js";
import purchaseRequestRoutes from "../src/features/purchaseRequest/purchase.request.routes.js";
import {
    validateRoleCombination,
    resolveInvitationRoleTransition,
} from "../src/utils/role.policy.js";

test("role policy allows SELLER and BUYER together but rejects OWNER or ADMIN combinations", () => {
    assert.deepEqual(validateRoleCombination(["SELLER", "BUYER"]), ["SELLER", "BUYER"]);
    assert.deepEqual(validateRoleCombination(["OWNER"]), ["OWNER"]);
    assert.deepEqual(validateRoleCombination(["ADMIN"]), ["ADMIN"]);

    assert.throws(
        () => validateRoleCombination(["OWNER", "SELLER"]),
        (err) => err.status === 400
    );
    assert.throws(
        () => validateRoleCombination(["ADMIN", "BUYER"]),
        (err) => err.status === 400
    );
    assert.throws(
        () => validateRoleCombination(["OWNER", "ADMIN"]),
        (err) => err.status === 400
    );
});

test("invitation role transition merges SELLER+BUYER, blocks OWNER/ADMIN+trade, and replaces on promotion or transfer", () => {
    assert.deepEqual(
        resolveInvitationRoleTransition({
            sameCompany: true,
            existingRoleNames: ["SELLER"],
            invitedRoleName: "BUYER",
        }),
        { mode: "MERGE", nextRoles: ["SELLER", "BUYER"] }
    );

    assert.deepEqual(
        resolveInvitationRoleTransition({
            sameCompany: true,
            existingRoleNames: ["SELLER", "BUYER"],
            invitedRoleName: "ADMIN",
        }),
        { mode: "SET", nextRoles: ["ADMIN"] }
    );

    assert.deepEqual(
        resolveInvitationRoleTransition({
            sameCompany: false,
            existingRoleNames: ["OWNER"],
            invitedRoleName: "SELLER",
        }),
        { mode: "SET", nextRoles: ["SELLER"] }
    );

    assert.throws(
        () =>
            resolveInvitationRoleTransition({
                sameCompany: true,
                existingRoleNames: ["OWNER"],
                invitedRoleName: "SELLER",
            }),
        (err) => err.status === 400
    );

    assert.throws(
        () =>
            resolveInvitationRoleTransition({
                sameCompany: true,
                existingRoleNames: ["ADMIN"],
                invitedRoleName: "BUYER",
            }),
        (err) => err.status === 400
    );
});

test("GET /api/purchase-requests scopes buyer vs seller views by role", async (t) => {
    process.env.ACCESS_TOKEN_SECRET_KEY = "test-role-policy-secret";
    const userDelegate = prisma.user;
    const prDelegate = prisma.purchaseRequest;
    const origFindUnique = userDelegate.findUnique;
    const origFindMany = prDelegate.findMany;

    const rolesByUser = {
        "u-seller": [{ name: "SELLER" }],
        "u-buyer": [{ name: "BUYER" }],
        "u-both": [{ name: "SELLER" }, { name: "BUYER" }],
        "u-owner": [{ name: "OWNER" }],
    };

    userDelegate.findUnique = async ({ where }) => ({
        id: where.id,
        companyId: "company-1",
        status: "ACTIVE",
        roles: rolesByUser[where.id] ?? [{ name: "BUYER" }],
    });

    const queries = [];
    prDelegate.findMany = async (args) => {
        queries.push(args.where);
        return [{
            id: "pr-1",
            listingId: "l-1",
            buyerCompanyId: "company-1",
            buyerUserId: "u-buyer",
            requestedQuantity: 10,
            listingPriceAtRequest: 100,
            agreedUnitPrice: null,
            status: "PENDING",
            createdAt: new Date(),
            listing: { id: "l-1", title: "Scrap Steel", unit: "kg", companyId: "company-1", company: { name: "Co" } },
            buyerCompany: { name: "Buyer Co" },
            buyerUser: { id: "u-buyer", name: "Buyer", email: "b@example.com" },
            order: null,
        }];
    };

    t.after(() => {
        userDelegate.findUnique = origFindUnique;
        prDelegate.findMany = origFindMany;
    });

    const app = express();
    app.use("/api/purchase-requests", purchaseRequestRoutes);
    const server = app.listen(0);
    t.after(() => new Promise((resolve) => server.close(resolve)));
    await new Promise((resolve) => server.once("listening", resolve));
    const url = `http://127.0.0.1:${server.address().port}/api/purchase-requests`;

    const callAs = async (userId) => {
        const token = jwt.sign({ userId }, process.env.ACCESS_TOKEN_SECRET_KEY);
        const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
        assert.equal(res.status, 200);
        return res.json();
    };

    const sellerBody = await callAs("u-seller");
    assert.equal(sellerBody.data.buyer.length, 0);
    assert.equal(sellerBody.data.seller.length, 1);

    const buyerBody = await callAs("u-buyer");
    assert.equal(buyerBody.data.buyer.length, 1);
    assert.equal(buyerBody.data.seller.length, 0);

    const bothBody = await callAs("u-both");
    assert.equal(bothBody.data.buyer.length, 1);
    assert.equal(bothBody.data.seller.length, 1);

    const ownerBody = await callAs("u-owner");
    assert.equal(ownerBody.data.buyer.length, 1);
    assert.equal(ownerBody.data.seller.length, 1);
});
