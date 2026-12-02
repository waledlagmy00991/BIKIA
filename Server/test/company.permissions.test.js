import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";

import authRoutes from "../src/features/auth/auth.routes.js";
import listingRoutes from "../src/features/Listing/listing.routes.js";
import { createListingSchema } from "../src/features/Listing/create/listing.validator.js";
import { prisma } from "../src/config/db.js";

const SECRET = "test-access-secret";
const COMPANY_ID = "00000000-0000-4000-8000-000000000010";
const OWNER_ID = "00000000-0000-4000-8000-000000000011";
const ADMIN_ID = "00000000-0000-4000-8000-000000000012";
const OTHER_ADMIN_ID = "00000000-0000-4000-8000-000000000013";
const SELLER_ID = "00000000-0000-4000-8000-000000000014";

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/auth", authRoutes);
  app.use("/api/listings", listingRoutes);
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

function makeToken(userId) {
  process.env.ACCESS_TOKEN_SECRET_KEY = SECRET;
  return jwt.sign({ userId, companyId: COMPANY_ID, roles: [] }, SECRET);
}

test("company member permissions enforce OWNER vs ADMIN rules", async () => {
  const origFindUnique = prisma.user.findUnique;
  const origFindFirst = prisma.user.findFirst;
  const origUpdate = prisma.user.update;
  const origRoleFindUnique = prisma.role.findUnique;

  const users = {
    [OWNER_ID]: { id: OWNER_ID, companyId: COMPANY_ID, status: "ACTIVE", roles: [{ id: "r-owner", name: "OWNER" }] },
    [ADMIN_ID]: { id: ADMIN_ID, companyId: COMPANY_ID, status: "ACTIVE", roles: [{ id: "r-admin", name: "ADMIN" }] },
    [OTHER_ADMIN_ID]: { id: OTHER_ADMIN_ID, companyId: COMPANY_ID, status: "ACTIVE", roles: [{ id: "r-admin", name: "ADMIN" }], email: "other.admin@test.com", name: "Other Admin", company: { name: "Co" } },
    [SELLER_ID]: { id: SELLER_ID, companyId: COMPANY_ID, status: "ACTIVE", roles: [{ id: "r-seller", name: "SELLER" }], email: "seller@test.com", name: "Seller", company: { name: "Co" } },
  };

  prisma.user.findUnique = async ({ where }) => {
    if (where.id) return users[where.id] ?? null;
    if (where.email) return Object.values(users).find((u) => u.email === where.email) ?? null;
    return null;
  };
  prisma.user.findFirst = async ({ where }) => {
    const u = users[where.id];
    if (!u || u.companyId !== where.companyId || u.status === "INACTIVE") return null;
    return u;
  };
  prisma.role.findUnique = async ({ where }) => ({ id: `role-${where.name}`, name: where.name });
  prisma.user.update = async ({ where, data }) => {
    const current = users[where.id];
    const nextRoles = data.roles?.set
      ? data.roles.set.map((r) => ({ id: r.id, name: r.id.replace("role-", "") }))
      : current.roles;
    const updated = { ...current, ...data, roles: nextRoles };
    users[where.id] = updated;
    return updated;
  };

  try {
    await withServer(makeApp(), async (base) => {
      // ADMIN cannot modify another ADMIN
      const res1 = await fetch(`${base}/api/auth/company/members/${OTHER_ADMIN_ID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${makeToken(ADMIN_ID)}` },
        body: JSON.stringify({ role: "BUYER" }),
      });
      assert.equal(res1.status, 403);

      // ADMIN cannot promote SELLER to ADMIN
      const res2 = await fetch(`${base}/api/auth/company/members/${SELLER_ID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${makeToken(ADMIN_ID)}` },
        body: JSON.stringify({ role: "ADMIN" }),
      });
      assert.equal(res2.status, 403);

      // ADMIN can change SELLER to BUYER
      const res3 = await fetch(`${base}/api/auth/company/members/${SELLER_ID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${makeToken(ADMIN_ID)}` },
        body: JSON.stringify({ role: "BUYER" }),
      });
      assert.equal(res3.status, 200);
      const body3 = await res3.json();
      assert.deepEqual(body3.data.member.roles, ["BUYER"]);

      // OWNER cannot be modified
      const res4 = await fetch(`${base}/api/auth/company/members/${OWNER_ID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${makeToken(OWNER_ID)}` },
        body: JSON.stringify({ role: "BUYER" }),
      });
      assert.equal(res4.status, 403);

      // OWNER can demote/remove ADMIN (soft INACTIVE)
      const res5 = await fetch(`${base}/api/auth/company/members/${OTHER_ADMIN_ID}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${makeToken(OWNER_ID)}` },
      });
      assert.equal(res5.status, 200);
      assert.equal(users[OTHER_ADMIN_ID].status, "INACTIVE");
    });
  } finally {
    prisma.user.findUnique = origFindUnique;
    prisma.user.findFirst = origFindFirst;
    prisma.user.update = origUpdate;
    prisma.role.findUnique = origRoleFindUnique;
  }
});

test("createListingSchema parses JSON string specifications from FormData and defaults salesMethod", () => {
  const parsed = createListingSchema.safeParse({
    title: "Clean Copper Wire Scrap",
    description: "High purity bare bright copper wire scrap ready for pickup.",
    type: "FIXED",
    price: "150.50",
    totalQuantity: "100",
    unit: "kg",
    condition: "scrap",
    governorate: "Egypt",
    city: "Cairo",
    fullAddress: "10 Industrial Zone, Cairo",
    shippingResponsibility: "BUYER",
    categoryId: "00000000-0000-4000-8000-000000000099",
    specifications: JSON.stringify({ negotiable: true, shippingIncluded: false }),
  });

  assert.equal(parsed.success, true);
  assert.equal(parsed.data.salesMethod, "FIXED_PRICE");
  assert.deepEqual(parsed.data.specifications, { negotiable: true, shippingIncluded: false });
});

test("GET /api/listings/categories returns active allowed categories without admin role", async () => {
  const origFindMany = prisma.materialCategory.findMany;
  prisma.materialCategory.findMany = async ({ where }) => {
    assert.equal(where.eligibility, "ALLOWED");
    assert.equal(where.isActive, true);
    return [{ id: "00000000-0000-4000-8000-000000000001", name: "Metals" }];
  };
  try {
    await withServer(makeApp(), async (base) => {
      const res = await fetch(`${base}/api/listings/categories`);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.data.length, 1);
      assert.equal(body.data[0].name, "Metals");
    });
  } finally {
    prisma.materialCategory.findMany = origFindMany;
  }
});
