import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFile } from "node:fs/promises";
import express from "express";
import jwt from "jsonwebtoken";
import { test } from "node:test";
import { prisma } from "../src/config/db.js";
import { connectDB } from "../src/config/db.js";
import generateAccessTokenFromRefreshToken from "../src/middlewares/generate.access.token.from.refresh.token.js";
import { verifyAccessToken } from "../src/middlewares/verify.tokens.js";
import logout from "../src/features/auth/logout.js";
import resetPasswordService from "../src/features/auth/resetPassword/reset.password.service.js";
import forgotPasswordService from "../src/features/auth/forgotPassword/forgot.password.service.js";
import { globalErrorHandler } from "../src/app.js";
import { hashRefreshToken } from "../src/utils/hashing.js";

const makeRefreshApp = (refreshUser) => {
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
        req.cookies = { refreshToken: req.headers["x-refresh-token"] };
        next();
    });
    app.get("/refresh", generateAccessTokenFromRefreshToken);
    app.post("/logout", logout);
    app.use((error, req, res, next) => {
        res.status(error.status || 500).json({ success: false, message: error.message });
    });
    return app;
};

test("active user can refresh successfully", async () => {
    process.env.REFRESH_TOKEN_SECRET_KEY = "test-refresh-secret";
    process.env.ACCESS_TOKEN_SECRET_KEY = "test-access-secret";
    const refreshToken = jwt.sign({ id: "active-user" }, process.env.REFRESH_TOKEN_SECRET_KEY);
    const hashed = await hashRefreshToken(refreshToken);
    const original = prisma.user.findUnique;
    prisma.user.findUnique = async () => ({
        id: "active-user",
        status: "ACTIVE",
        companyId: "company-1",
        refreshToken: hashed,
        roles: [{ name: "BUYER" }],
    });
    try {
        const app = makeRefreshApp();
        const server = app.listen(0);
        await new Promise((resolve) => server.once("listening", resolve));
        const response = await fetch(`http://127.0.0.1:${server.address().port}/refresh`, {
            headers: { "x-refresh-token": refreshToken },
        });
        assert.equal(response.status, 200);
        const body = await response.json();
        assert.equal(typeof body.accessToken, "string");
        await new Promise((resolve) => server.close(resolve));
    } finally {
        prisma.user.findUnique = original;
    }
});

for (const status of ["INACTIVE", "SUSPENDED"]) {
    test(`${status.toLowerCase()} user cannot refresh`, async () => {
        process.env.REFRESH_TOKEN_SECRET_KEY = "test-refresh-secret";
        process.env.ACCESS_TOKEN_SECRET_KEY = "test-access-secret";
        const refreshToken = jwt.sign({ id: `${status}-user` }, process.env.REFRESH_TOKEN_SECRET_KEY);
        const original = prisma.user.findUnique;
        prisma.user.findUnique = async () => ({
            id: `${status}-user`,
            status,
            companyId: "company-1",
            refreshToken: await hashRefreshToken(refreshToken),
            roles: [{ name: "BUYER" }],
        });
        try {
            const app = makeRefreshApp();
            const server = app.listen(0);
            await new Promise((resolve) => server.once("listening", resolve));
            const response = await fetch(`http://127.0.0.1:${server.address().port}/refresh`, {
                headers: { "x-refresh-token": refreshToken },
            });
            assert.equal(response.status, 401);
            await new Promise((resolve) => server.close(resolve));
        } finally {
            prisma.user.findUnique = original;
        }
    });
}

test("expired and malformed refresh tokens return 401", async () => {
    process.env.REFRESH_TOKEN_SECRET_KEY = "test-refresh-secret";
    const app = makeRefreshApp();
    const server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    const expired = jwt.sign({ id: "expired-user" }, process.env.REFRESH_TOKEN_SECRET_KEY, { expiresIn: "-1s" });
    const expiredResponse = await fetch(`${baseUrl}/refresh`, {
        headers: { "x-refresh-token": expired },
    });
    assert.equal(expiredResponse.status, 401);

    const malformedResponse = await fetch(`${baseUrl}/refresh`, {
        headers: { "x-refresh-token": "not-a-jwt" },
    });
    assert.equal(malformedResponse.status, 401);
    await new Promise((resolve) => server.close(resolve));
});

test("logout handles expired and malformed refresh tokens safely", async () => {
    process.env.REFRESH_TOKEN_SECRET_KEY = "test-refresh-secret";
    const app = makeRefreshApp();
    const server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    const malformedResponse = await fetch(`${baseUrl}/logout`, {
        method: "POST",
        headers: { "x-refresh-token": "not-a-jwt" },
    });
    assert.equal(malformedResponse.status, 401);

    const expired = jwt.sign({ id: "expired-user" }, process.env.REFRESH_TOKEN_SECRET_KEY, { expiresIn: "-1s" });
    const expiredResponse = await fetch(`${baseUrl}/logout`, {
        method: "POST",
        headers: { "x-refresh-token": expired },
    });
    assert.equal(expiredResponse.status, 401);
    await new Promise((resolve) => server.close(resolve));
});

test("expired and malformed access tokens return 401", async () => {
    process.env.ACCESS_TOKEN_SECRET_KEY = "test-access-secret";
    const app = express();
    app.get("/protected", verifyAccessToken, (req, res) => res.json({ success: true }));
    app.use((error, req, res, next) => {
        res.status(error.status || 500).json({ success: false, message: error.message });
    });
    const server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    const expired = jwt.sign({ userId: "user-1" }, process.env.ACCESS_TOKEN_SECRET_KEY, { expiresIn: "-1s" });
    const expiredResponse = await fetch(`${baseUrl}/protected`, {
        headers: { Authorization: `Bearer ${expired}` },
    });
    assert.equal(expiredResponse.status, 401);

    const malformedResponse = await fetch(`${baseUrl}/protected`, {
        headers: { Authorization: "Bearer not-a-jwt" },
    });
    assert.equal(malformedResponse.status, 401);
    await new Promise((resolve) => server.close(resolve));
});

test("password reset rejects missing, non-string, and short passwords", async () => {
    await assert.rejects(resetPasswordService("token", undefined), (error) => error.status === 400);
    await assert.rejects(resetPasswordService("token", 12345678), (error) => error.status === 400);
    await assert.rejects(resetPasswordService("token", "short"), (error) => error.status === 400);
});

test("valid password reset still works", async () => {
    const rawToken = "valid-reset-token";
    const hashedToken = crypto.createHash("sha256").update(rawToken).digest("hex");
    let updatedData;
    const db = {
        user: {
            findUnique: async () => ({
                id: "user-1",
                resetPasswordExpiresAt: new Date(Date.now() + 60_000),
            }),
            update: async ({ data }) => {
                updatedData = data;
                return { id: "user-1" };
            },
        },
    };
    const original = prisma.user;
    prisma.user = db.user;
    try {
        const result = await resetPasswordService(rawToken, "ValidPassword123!");
        assert.equal(result.message, "Password has been reset successfully");
        assert.equal(typeof updatedData.password, "string");
        assert.equal(updatedData.resetPasswordToken, null);
    } finally {
        prisma.user = original;
    }
});

test("forgot password returns the same public response for existing and nonexistent emails", async () => {
    const publicMessage = "If an account exists for this email, a password reset link has been sent";
    let mailCount = 0;
    const db = {
        user: {
            findUnique: async ({ where }) => where.email === "existing@example.com"
                ? { id: "user-1", email: "existing@example.com", name: "Existing" }
                : null,
            update: async () => ({ id: "user-1" }),
        },
    };
    const sendMailImpl = async () => { mailCount += 1; };

    const existing = await forgotPasswordService("existing@example.com", {
        db,
        sendMailImpl,
        env: { CLIENT_URL: "https://client.example.com" },
    });
    const missing = await forgotPasswordService("missing@example.com", {
        db,
        sendMailImpl,
        env: { CLIENT_URL: "https://client.example.com" },
    });

    assert.equal(existing.message, publicMessage);
    assert.equal(missing.message, publicMessage);
    assert.equal(mailCount, 1);
});

test("unexpected internal errors return generic production responses", () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    const response = {
        statusCode: null,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; },
    };
    globalErrorHandler(new Error("database password and secret"), {}, response, () => {});
    assert.equal(response.statusCode, 500);
    assert.equal(response.body.message, "Internal Server Error");
    process.env.NODE_ENV = previous;
});

test("operational errors preserve their intended status codes and messages", () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    const error = new Error("Payment method is invalid");
    error.status = 400;
    const response = {
        statusCode: null,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; },
    };
    globalErrorHandler(error, {}, response, () => {});
    assert.equal(response.statusCode, 400);
    assert.equal(response.body.message, "Payment method is invalid");
    process.env.NODE_ENV = previous;
});

test("database connection failure propagates without calling process.exit", async () => {
    const originalConnect = prisma.$connect;
    const originalExit = process.exit;
    let exitCalled = false;
    process.exit = () => { exitCalled = true; };
    prisma.$connect = async () => { throw new Error("connection refused"); };
    try {
        await assert.rejects(connectDB(), /Database connection failed/);
        assert.equal(exitCalled, false);
    } finally {
        prisma.$connect = originalConnect;
        process.exit = originalExit;
    }
});

test("sensitive debug logging is absent from application source", async () => {
    const files = [
        "../src/features/auction/auction.controller.js",
        "../src/features/auth/companyVerification/company.verification.controller.js",
        "../src/features/auth/companyVerification/company.verification.service.js",
        "../src/features/auth/companyVerification/company.verification.validator.js",
        "../src/features/payment/mock/mock.payment.config.js",
    ];
    for (const relative of files) {
        const content = await readFile(new URL(relative, import.meta.url), "utf8");
        assert.doesNotMatch(content, /console\.(log|info|debug)\s*\(/);
    }
});
