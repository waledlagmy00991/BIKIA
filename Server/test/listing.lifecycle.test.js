import assert from "node:assert/strict";
import { test } from "node:test";
import { prisma } from "../src/config/db.js";
import { toDecimal } from "../src/features/auction/money.js";
import updateListingService from "../src/features/Listing/update/update.listing.service.js";
import deleteListingService from "../src/features/Listing/delete/delete.listing.service.js";
import {
    getCompanyListingByIdService,
    getCompanyListingsService,
} from "../src/features/Listing/read/listing.read.service.js";

const LISTING_ID = "00000000-0000-4000-8000-000000000101";
const COMPANY_ID = "00000000-0000-4000-8000-000000000201";
const CREATOR_ID = "00000000-0000-4000-8000-000000000301";
const OTHER_SELLER_ID = "00000000-0000-4000-8000-000000000302";

function makeStoredListing(overrides = {}) {
    return {
        id: LISTING_ID,
        title: "Clean Aluminum Sheets",
        description: "Sorted aluminum offcuts ready for recycling and melt processing.",
        type: "FIXED",
        status: "PUBLISHED",
        salesMethod: "FIXED_PRICE",
        price: toDecimal("120.00"),
        totalQuantity: toDecimal("500.000"),
        availableQuantity: toDecimal("500.000"),
        reservedQuantity: toDecimal("0.000"),
        minimumOrderQuantity: null,
        unit: "kg",
        condition: "used",
        storageRequirements: null,
        defects: null,
        specifications: { negotiable: true, shippingIncluded: false },
        governorate: "Cairo",
        city: "Maadi",
        fullAddress: "14 Industrial St, Maadi",
        shippingResponsibility: "SELLER",
        publishedAt: new Date("2026-11-01T10:00:00Z"),
        createdAt: new Date("2026-11-01T09:00:00Z"),
        updatedAt: new Date("2026-11-01T10:00:00Z"),
        companyId: COMPANY_ID,
        createdById: CREATOR_ID,
        categoryId: "00000000-0000-4000-8000-000000000401",
        company: { id: COMPANY_ID, name: "Green Co", verificationStatus: "VERIFIED", isPlatformAccount: false },
        category: { id: "00000000-0000-4000-8000-000000000401", name: "Aluminum", eligibility: "ALLOWED", isActive: true },
        media: [],
        purchaseRequests: [],
        auction: null,
        ...overrides,
    };
}

test("editing a published listing resets status to PENDING_AI_REVIEW, clears publishedAt, and notifies admins", async (t) => {
    const origTransaction = prisma.$transaction;
    let updatedPayload = null;
    let adminNotifications = 0;

    prisma.$transaction = async (fn) => {
        const stored = makeStoredListing();
        const tx = {
            $queryRaw: async () => [],
            listing: {
                findFirst: async () => stored,
                findUnique: async () => ({ createdById: CREATOR_ID }),
                update: async ({ data }) => {
                    updatedPayload = data;
                    return { ...stored, ...data };
                },
            },
            purchaseRequest: { update: async () => ({}), updateMany: async () => ({ count: 0 }) },
            listingMedia: { deleteMany: async () => ({ count: 0 }), createMany: async () => ({ count: 0 }) },
            user: {
                findMany: async ({ where }) => {
                    if (
                        where.roles?.some?.name === "SITE_ADMIN" ||
                        where.roles?.some?.name?.in?.includes("SITE_ADMIN")
                    ) {
                        return [{ id: "site-admin-1" }];
                    }
                    return where.id?.in?.map((id) => ({ id })) ?? [];
                },
            },
            userNotification: {
                createMany: async ({ data }) => ({ count: data.length }),
            },
            adminNotification: {
                createMany: async ({ data }) => {
                    adminNotifications += data.length;
                    return { count: data.length };
                },
            },
        };
        return fn(tx);
    };
    t.after(() => {
        prisma.$transaction = origTransaction;
    });

    const updated = await updateListingService(
        LISTING_ID,
        { title: "Updated Aluminum Sheets", price: 145 },
        COMPANY_ID,
        CREATOR_ID,
        ["SELLER"]
    );

    assert.equal(updatedPayload.title, "Updated Aluminum Sheets");
    assert.equal(updatedPayload.status, "PENDING_AI_REVIEW");
    assert.equal(updatedPayload.publishedAt, null);
    assert.equal(updated.status, "PENDING_AI_REVIEW");
    assert.equal(adminNotifications, 1);
});

test("editing a listing is blocked for another non-admin seller and for archived listings", async (t) => {
    const origTransaction = prisma.$transaction;
    let currentListing = makeStoredListing();

    prisma.$transaction = async (fn) => {
        const tx = {
            $queryRaw: async () => [],
            listing: {
                findFirst: async () => currentListing,
            },
        };
        return fn(tx);
    };
    t.after(() => {
        prisma.$transaction = origTransaction;
    });

    await assert.rejects(
        updateListingService(LISTING_ID, { title: "Unauthorized Edit" }, COMPANY_ID, OTHER_SELLER_ID, ["SELLER"]),
        { status: 403 }
    );

    currentListing = makeStoredListing({ status: "ARCHIVED" });
    await assert.rejects(
        updateListingService(LISTING_ID, { title: "Archived Edit" }, COMPANY_ID, CREATOR_ID, ["SELLER"]),
        { status: 409 }
    );
});

test("deleting a listing archives it when allowed and rejects unauthorized sellers or paid requests", async (t) => {
    const origTransaction = prisma.$transaction;
    let stored = makeStoredListing();
    let blocking = null;
    let archived = false;

    prisma.$transaction = async (fn) => {
        const tx = {
            listing: {
                findFirst: async () => stored,
                findUnique: async () => ({ createdById: CREATOR_ID }),
                update: async ({ data }) => {
                    archived = data.status === "ARCHIVED";
                    return { ...stored, ...data };
                },
            },
            user: {
                findMany: async ({ where }) =>
                    where.id?.in?.map((id) => ({ id })) ?? [],
            },
            userNotification: {
                createMany: async ({ data }) => ({ count: data.length }),
            },
            purchaseRequest: {
                findFirst: async () => blocking,
            },
        };
        return fn(tx);
    };
    t.after(() => {
        prisma.$transaction = origTransaction;
    });

    await assert.rejects(
        deleteListingService(LISTING_ID, OTHER_SELLER_ID, COMPANY_ID, ["SELLER"]),
        { status: 403 }
    );

    blocking = { id: "pr-1", status: "APPROVED" };
    await assert.rejects(
        deleteListingService(LISTING_ID, CREATOR_ID, COMPANY_ID, ["SELLER"]),
        { status: 409 }
    );

    blocking = null;
    const res = await deleteListingService(LISTING_ID, CREATOR_ID, COMPANY_ID, ["SELLER"]);
    assert.equal(res.status, "ARCHIVED");
    assert.equal(archived, true);
});

test("company listing reads exclude archived listings and check creator or company admin permissions", async (t) => {
    const origFindMany = prisma.listing.findMany;
    const origFindFirst = prisma.listing.findFirst;
    let capturedWhere = null;

    prisma.listing.findMany = async ({ where }) => {
        capturedWhere = where;
        return [makeStoredListing()];
    };
    prisma.listing.findFirst = async () => makeStoredListing({ status: "PENDING_AI_REVIEW" });
    t.after(() => {
        prisma.listing.findMany = origFindMany;
        prisma.listing.findFirst = origFindFirst;
    });

    const list = await getCompanyListingsService(COMPANY_ID);
    assert.equal(list.length, 1);
    assert.deepEqual(capturedWhere.status, { not: "ARCHIVED" });

    await assert.rejects(
        getCompanyListingByIdService(LISTING_ID, COMPANY_ID, OTHER_SELLER_ID, ["SELLER"]),
        { status: 403 }
    );

    const editableByAdmin = await getCompanyListingByIdService(LISTING_ID, COMPANY_ID, OTHER_SELLER_ID, ["ADMIN"]);
    assert.equal(editableByAdmin.id, LISTING_ID);
    assert.equal(editableByAdmin.status, "PENDING_AI_REVIEW");
});
