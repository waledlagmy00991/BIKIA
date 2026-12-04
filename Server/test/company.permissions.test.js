import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";

import authRoutes from "../src/features/auth/auth.routes.js";
import invitationRoutes from "../src/features/invitation/invitation.routes.js";
import acceptInvitationService from "../src/features/invitation/accept/accept.invitation.service.js";
import completeInvitationService from "../src/features/invitation/complete/complete.invitation.service.js";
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
  app.use("/api/invitations", invitationRoutes);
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

test("saved addresses API persists, switches default, and scopes by user", async () => {
  const origUserFindUnique = prisma.user.findUnique;
  const origTransaction = prisma.$transaction;
  const origFindMany = prisma.address.findMany;
  const origFindFirst = prisma.address.findFirst;
  const origCount = prisma.address.count;
  const origCreate = prisma.address.create;
  const origUpdate = prisma.address.update;
  const origUpdateMany = prisma.address.updateMany;
  const origDelete = prisma.address.delete;

  const store = [];
  let seq = 1;
  const makeUuid = (n) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;

  prisma.user.findUnique = async ({ where }) => ({
    id: where.id,
    companyId: COMPANY_ID,
    status: "ACTIVE",
    roles: [{ name: "BUYER" }],
  });

  const txClient = {
    address: {
      count: async ({ where }) => store.filter((a) => a.userId === where.userId).length,
      updateMany: async ({ where, data }) => {
        let count = 0;
        for (const item of store) {
          if (item.userId === where.userId && (!where.id?.not || item.id !== where.id.not)) {
            Object.assign(item, data);
            count += 1;
          }
        }
        return { count };
      },
      create: async ({ data }) => {
        const record = {
          id: makeUuid(seq++),
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        store.push(record);
        return record;
      },
      update: async ({ where, data }) => {
        const item = store.find((a) => a.id === where.id);
        Object.assign(item, data, { updatedAt: new Date() });
        return item;
      },
      delete: async ({ where }) => {
        const idx = store.findIndex((a) => a.id === where.id);
        return store.splice(idx, 1)[0];
      },
      findFirst: async ({ where }) => store.find((a) => a.userId === where.userId) ?? null,
    },
  };

  prisma.$transaction = async (fn) => fn(txClient);
  prisma.address.findMany = async ({ where }) => store.filter((a) => a.userId === where.userId);
  prisma.address.findFirst = async ({ where }) =>
    store.find((a) => a.id === where.id && a.userId === where.userId) ?? null;
  prisma.address.count = txClient.address.count;
  prisma.address.create = txClient.address.create;
  prisma.address.update = txClient.address.update;
  prisma.address.updateMany = txClient.address.updateMany;
  prisma.address.delete = txClient.address.delete;

  try {
    await withServer(makeApp(), async (base) => {
      const headers = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${makeToken(SELLER_ID)}`,
      };

      const resCreate = await fetch(`${base}/api/auth/addresses`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          gov: 0,
          city: "Nasr City",
          street: "Makram Ebeid St",
          building: "12",
          details: "Floor 2, office 4 near the corner",
          landmark: "Next to mosque",
          phone: "01012345678",
        }),
      });
      assert.equal(resCreate.status, 201);
      const created = (await resCreate.json()).data.address;
      assert.equal(created.isDefault, true);
      assert.equal(created.city, "Nasr City");

      const resList = await fetch(`${base}/api/auth/addresses`, { headers });
      assert.equal(resList.status, 200);
      assert.equal((await resList.json()).data.addresses.length, 1);

      const resOtherUser = await fetch(`${base}/api/auth/addresses/${created.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${makeToken(ADMIN_ID)}` },
      });
      assert.equal(resOtherUser.status, 404);

      const resDelete = await fetch(`${base}/api/auth/addresses/${created.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${makeToken(SELLER_ID)}` },
      });
      assert.equal(resDelete.status, 200);
      assert.equal(store.length, 0);
    });
  } finally {
    prisma.user.findUnique = origUserFindUnique;
    prisma.$transaction = origTransaction;
    prisma.address.findMany = origFindMany;
    prisma.address.findFirst = origFindFirst;
    prisma.address.count = origCount;
    prisma.address.create = origCreate;
    prisma.address.update = origUpdate;
    prisma.address.updateMany = origUpdateMany;
    prisma.address.delete = origDelete;
  }
});

test("invitations transfer external users to the inviting company and merge same-company roles", async (t) => {
  const prevAccess = process.env.ACCESS_TOKEN_SECRET_KEY;
  const prevRefresh = process.env.REFRESH_TOKEN_SECRET_KEY;
  process.env.ACCESS_TOKEN_SECRET_KEY = SECRET;
  process.env.REFRESH_TOKEN_SECRET_KEY = "test-refresh-secret";

  const origTransaction = prisma.$transaction;
  const origInvFindUnique = prisma.invitation.findUnique;
  const origUserFindUnique = prisma.user.findUnique;

  t.after(() => {
    process.env.ACCESS_TOKEN_SECRET_KEY = prevAccess;
    process.env.REFRESH_TOKEN_SECRET_KEY = prevRefresh;
    prisma.$transaction = origTransaction;
    prisma.invitation.findUnique = origInvFindUnique;
    prisma.user.findUnique = origUserFindUnique;
  });

  const OTHER_CO = "00000000-0000-4000-8000-000000000099";
  const BUYER_ROLE = { id: "role-buyer", name: "BUYER" };
  const SELLER_ROLE = { id: "role-seller", name: "SELLER" };
  const OWNER_ROLE = { id: "role-owner", name: "OWNER" };

  const companies = {
    [COMPANY_ID]: { id: COMPANY_ID, name: "Target Co", status: "ACTIVE", verificationStatus: "VERIFIED", isPlatformAccount: false },
    [OTHER_CO]: { id: OTHER_CO, name: "Old Co", status: "ACTIVE", verificationStatus: "VERIFIED", isPlatformAccount: false },
  };
  const usersByEmail = {
    "ext@test.com": {
      id: "00000000-0000-4000-8000-000000000051",
      name: "External User",
      email: "ext@test.com",
      phone: "01000000051",
      status: "ACTIVE",
      companyId: OTHER_CO,
      company: companies[OTHER_CO],
      roles: [OWNER_ROLE],
    },
    "same@test.com": {
      id: "00000000-0000-4000-8000-000000000052",
      name: "Same Co User",
      email: "same@test.com",
      phone: "01000000052",
      status: "ACTIVE",
      companyId: COMPANY_ID,
      company: companies[COMPANY_ID],
      roles: [SELLER_ROLE],
    },
  };

  let activeInvitation = {
    id: "inv-1",
    email: "ext@test.com",
    status: "PENDING",
    expiresAt: new Date(Date.now() + 60_000),
    companyId: COMPANY_ID,
    roleId: BUYER_ROLE.id,
    company: companies[COMPANY_ID],
    role: BUYER_ROLE,
  };

  const txClient = {
    invitation: {
      findUnique: async () => activeInvitation,
      updateMany: async () => {
        activeInvitation.status = "ACCEPTED";
        return { count: 1 };
      },
    },
    user: {
    findMany: async ({ where }) => {
      let users = Object.values(usersByEmail).filter((user) => user.status === "ACTIVE");
      if (where.id?.in) {
        users = users.filter((user) => where.id.in.includes(user.id));
      }
      if (where.companyId) {
        users = users.filter((user) => user.companyId === where.companyId);
      }
      const roleNames = where.roles?.some?.name?.in;
      if (roleNames) {
        users = users.filter((user) => user.roles.some((role) => roleNames.includes(role.name)));
      }
      return users.map(({ id }) => ({ id }));
    },
      findUnique: async ({ where }) => {
        if (where.email) return usersByEmail[where.email] ?? null;
        return Object.values(usersByEmail).find((u) => u.id === where.id) ?? null;
      },
      update: async ({ where, data }) => {
        const u = Object.values(usersByEmail).find((item) => item.id === where.id);
        if (data.companyId) {
          u.companyId = data.companyId;
          u.company = companies[data.companyId];
        }
        if (data.status) u.status = data.status;
        if (data.roles?.set) {
          u.roles = data.roles.set.map((r) => (r.id === BUYER_ROLE.id ? BUYER_ROLE : SELLER_ROLE));
        }
        if (data.roles?.connect) {
          const add = data.roles.connect.id === BUYER_ROLE.id ? BUYER_ROLE : SELLER_ROLE;
          if (!u.roles.some((r) => r.id === add.id)) u.roles.push(add);
        }
        return u;
      },
      count: async () => 0,
    },
    company: {
      update: async ({ where, data }) => Object.assign(companies[where.id], data),
    },
    userNotification: {
      createMany: async ({ data }) => ({ count: data.length }),
    },
  };

  prisma.$transaction = async (fn) => fn(txClient);
  prisma.invitation.findUnique = async () => activeInvitation;
  prisma.user.findUnique = txClient.user.findUnique;

  // 1) Cross-company verified user transfer succeeds cleanly and changes company + role
  const acceptedInfo = await acceptInvitationService("raw-token-1");
  assert.equal(acceptedInfo.existingCompany.name, "Old Co");
  assert.equal(acceptedInfo.requiresTransferConfirmation, true);

  const transferred = await completeInvitationService({
    token: "raw-token-1",
    confirmTransfer: true,
  });
  assert.equal(transferred.company.id, COMPANY_ID);
  assert.deepEqual(transferred.roles, ["BUYER"]);
  const decodedTransfer = jwt.verify(transferred.accessToken, SECRET);
  assert.equal(decodedTransfer.companyId, COMPANY_ID);
  assert.deepEqual(decodedTransfer.roles, ["BUYER"]);
  assert.equal(companies[OTHER_CO].status, "ACTIVE");

  // 2) Same-company user merges new BUYER role alongside existing SELLER role
  activeInvitation = {
    id: "inv-2",
    email: "same@test.com",
    status: "PENDING",
    expiresAt: new Date(Date.now() + 60_000),
    companyId: COMPANY_ID,
    roleId: BUYER_ROLE.id,
    company: companies[COMPANY_ID],
    role: BUYER_ROLE,
  };
  const merged = await completeInvitationService({ token: "raw-token-2" });
  assert.deepEqual(merged.roles.sort(), ["BUYER", "SELLER"]);
  const decodedMerged = jwt.verify(merged.accessToken, SECRET);
  assert.deepEqual(decodedMerged.roles.sort(), ["BUYER", "SELLER"]);

  // 3) GET /api/invitations/accept redirects cleanly without 404
  await withServer(makeApp(), async (base) => {
    const res = await fetch(`${base}/api/invitations/accept?token=abc123`, { redirect: "manual" });
    assert.equal(res.status, 302);
    assert.match(res.headers.get("location") || "", /\/invitations\/accept\?token=abc123$/);
  });
});
