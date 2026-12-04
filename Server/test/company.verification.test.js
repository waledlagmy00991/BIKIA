import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import { Writable } from "node:stream";

import authRoutes from "../src/features/auth/auth.routes.js";
import adminRoutes from "../src/features/admin/admin.routes.js";
import cloudinary from "../src/config/cloudinary.js";
import { prisma } from "../src/config/db.js";

const SECRET = "test-access-secret";
const COMPANY_ID = "00000000-0000-4000-8000-000000000020";
const OWNER_ID = "00000000-0000-4000-8000-000000000021";
const SELLER_ID = "00000000-0000-4000-8000-000000000022";
const SITE_ADMIN_ID = "00000000-0000-4000-8000-000000000023";
const PLATFORM_ID = "00000000-0000-4000-8000-000000000024";

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/auth", authRoutes);
  app.use("/api/admin", adminRoutes);
  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ success: false, message: err.message });
  });
  return app;
}

async function withServer(app, fn) {
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

function tokenFor(userId, companyId) {
  process.env.ACCESS_TOKEN_SECRET_KEY = SECRET;
  return jwt.sign({ userId, companyId, roles: [] }, SECRET);
}

function documentsForm({ commercialType = "application/pdf" } = {}) {
  const form = new FormData();
  form.append("commercialRegistration", new Blob(["%PDF-1"], { type: commercialType }), "commercial.pdf");
  form.append("taxRegistration", new Blob(["%PDF-2"], { type: "application/pdf" }), "tax.pdf");
  return form;
}

function installFakes() {
  const state = {
    company: { id: COMPANY_ID, isPlatformAccount: false, verificationStatus: "NOT_SUBMITTED" },
    documents: [],
    uploads: 0,
    audits: [],
  };
  const users = {
    [OWNER_ID]: { id: OWNER_ID, companyId: COMPANY_ID, status: "ACTIVE", roles: [{ name: "OWNER" }] },
    [SELLER_ID]: { id: SELLER_ID, companyId: COMPANY_ID, status: "ACTIVE", roles: [{ name: "SELLER" }] },
    [SITE_ADMIN_ID]: { id: SITE_ADMIN_ID, companyId: PLATFORM_ID, status: "ACTIVE", roles: [{ name: "SITE_ADMIN" }] },
  };

  const companyView = () => ({ ...state.company, documents: state.documents.map((doc) => ({ ...doc })) });
  const client = {
    user: {
      findUnique: async ({ where }) => users[where.id] ?? null,
      findMany: async () => [],
    },
    company: {
      findUnique: async ({ where }) => (where.id === COMPANY_ID ? companyView() : null),
      updateMany: async ({ where, data }) => {
        const allowed = where.verificationStatus.in.includes(state.company.verificationStatus);
        if (where.id !== COMPANY_ID || !allowed) return { count: 0 };
        Object.assign(state.company, data);
        return { count: 1 };
      },
      update: async ({ data }) => Object.assign(state.company, data),
    },
    companyDocument: {
      findMany: async () => state.documents.map((doc) => ({ ...doc })),
      upsert: async ({ where, create, update }) => {
        const type = where.companyId_documentType.documentType;
        const existing = state.documents.find((doc) => doc.documentType === type);
        if (existing) return Object.assign(existing, update);
        const doc = { id: `doc-${type}`, createdAt: new Date(), ...create };
        state.documents.push(doc);
        return doc;
      },
      updateMany: async ({ data }) => {
        state.documents.forEach((doc) => Object.assign(doc, data));
        return { count: state.documents.length };
      },
    },
    adminAuditLog: {
      create: async ({ data }) => {
        state.audits.push(data);
        return data;
      },
    },
  };

  const originals = {
    user: { ...prisma.user },
    company: { ...prisma.company },
    companyDocument: { ...prisma.companyDocument },
    adminAuditLog: { ...prisma.adminAuditLog },
    transaction: prisma.$transaction,
    uploadStream: cloudinary.uploader.upload_stream,
    destroy: cloudinary.uploader.destroy,
  };

  Object.assign(prisma.user, client.user);
  Object.assign(prisma.company, client.company);
  Object.assign(prisma.companyDocument, client.companyDocument);
  Object.assign(prisma.adminAuditLog, client.adminAuditLog);
  prisma.$transaction = async (fn) => fn(client);
  cloudinary.uploader.upload_stream = (options, callback) => {
    state.uploads += 1;
    const id = state.uploads;
    return new Writable({
      write(chunk, encoding, done) {
        done();
      },
      final(done) {
        callback(null, {
          secure_url: `https://res.cloudinary.com/demo/image/upload/doc-${id}.pdf`,
          public_id: `doc-${id}`,
          resource_type: "image",
        });
        done();
      },
    });
  };
  cloudinary.uploader.destroy = async () => ({ result: "ok" });

  const restore = () => {
    Object.assign(prisma.user, originals.user);
    Object.assign(prisma.company, originals.company);
    Object.assign(prisma.companyDocument, originals.companyDocument);
    Object.assign(prisma.adminAuditLog, originals.adminAuditLog);
    prisma.$transaction = originals.transaction;
    cloudinary.uploader.upload_stream = originals.uploadStream;
    cloudinary.uploader.destroy = originals.destroy;
  };

  return { state, restore };
}

const call = (base, path, { method = "GET", token, body, form } = {}) =>
  fetch(`${base}${path}`, {
    method,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && { "Content-Type": "application/json" }),
    },
    body: form ?? (body && JSON.stringify(body)),
  });

test("company verification: only the site admin decides, upload never verifies", async () => {
  const { state, restore } = installFakes();
  const owner = tokenFor(OWNER_ID, COMPANY_ID);
  const seller = tokenFor(SELLER_ID, COMPANY_ID);
  const siteAdmin = tokenFor(SITE_ADMIN_ID, PLATFORM_ID);
  const upload = (token, form = documentsForm()) =>
    call(base, "/api/auth/company-verification/documents", { method: "POST", token, form });
  const review = (token, body) =>
    call(base, `/api/admin/companies/${COMPANY_ID}/verification`, { method: "PATCH", token, body });
  let base;

  try {
    await withServer(makeApp(), async (url) => {
      base = url;

      assert.equal((await upload(seller)).status, 403);
      assert.equal((await upload(undefined)).status, 401);
      assert.equal(state.company.verificationStatus, "NOT_SUBMITTED");

      const badType = await upload(owner, documentsForm({ commercialType: "text/plain" }));
      assert.equal(badType.status, 400);

      const submitted = await upload(owner);
      assert.equal(submitted.status, 201);
      assert.equal(state.company.verificationStatus, "PENDING");
      assert.deepEqual(state.documents.map((doc) => doc.documentType).sort(), [
        "COMMERCIAL_REGISTRATION",
        "TAX_REGISTRATION",
      ]);
      assert.ok(state.documents.every((doc) => doc.status === "PENDING"));

      assert.equal((await upload(owner)).status, 409);

      assert.equal((await review(owner, { decision: "APPROVE" })).status, 403);
      assert.equal((await review(seller, { decision: "APPROVE" })).status, 403);
      assert.equal(state.company.verificationStatus, "PENDING");

      assert.equal((await review(siteAdmin, { decision: "REJECT" })).status, 400);
      assert.equal((await review(siteAdmin, { decision: "REJECT", reason: "   " })).status, 400);
      assert.equal((await review(siteAdmin, { decision: "REJECT", reason: "x".repeat(1001) })).status, 400);
      assert.equal(state.company.verificationStatus, "PENDING");

      const rejected = await review(siteAdmin, { decision: "REJECT", reason: "Tax certificate is unreadable" });
      assert.equal(rejected.status, 200);
      assert.equal(state.company.verificationStatus, "REJECTED");
      assert.ok(state.documents.every((doc) => doc.status === "REJECTED"));
      assert.equal(state.audits.at(-1).action, "COMPANY_VERIFICATION_REJECTED");

      assert.equal((await review(siteAdmin, { decision: "APPROVE" })).status, 409);
      assert.equal(state.company.verificationStatus, "REJECTED");

      const mine = await (await call(base, "/api/auth/company-verification/me", { token: owner })).json();
      assert.equal(mine.data.verificationStatus, "REJECTED");
      assert.equal(mine.data.documents[0].reviewNotes, "Tax certificate is unreadable");

      assert.equal((await upload(owner)).status, 201);
      assert.equal(state.company.verificationStatus, "PENDING");
      assert.ok(state.documents.every((doc) => doc.status === "PENDING" && doc.reviewNotes === null));

      const approved = await review(siteAdmin, { decision: "APPROVE" });
      assert.equal(approved.status, 200);
      assert.equal(state.company.verificationStatus, "VERIFIED");
      assert.ok(state.documents.every((doc) => doc.status === "APPROVED"));
      assert.equal(state.audits.at(-1).action, "COMPANY_VERIFICATION_APPROVED");

      assert.equal((await upload(owner)).status, 409);
      assert.equal(state.company.verificationStatus, "VERIFIED");
      assert.equal((await review(siteAdmin, { decision: "REJECT", reason: "late" })).status, 409);
    });
  } finally {
    restore();
  }
});
