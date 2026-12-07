import { prisma } from "../../config/db.js";
import generateError from "../../utils/generate.error.js";
import { notifyRoleUsers, notifyUser } from "../notifications/user.notification.service.js";

const SUPPORT_ROLES = ["SUPPORT_TEAM", "SITE_ADMIN"];
const INTEREST_NAME_MAX = 120;

const normalizeInterestIds = (value) => [
    ...new Set(
        (Array.isArray(value) ? value : [])
            .map((id) => String(id ?? "").trim())
            .filter(Boolean),
    ),
];

const normalizeInterestName = (value) =>
    String(value ?? "").trim().replace(/\s+/g, " ").slice(0, INTEREST_NAME_MAX);

const assertCategoriesExist = async (db, categoryIds) => {
    if (categoryIds.length === 0) return [];
    const categories = await db.materialCategory.findMany({
        where: { id: { in: categoryIds }, isActive: true },
        select: { id: true, name: true },
    });
    if (categories.length !== categoryIds.length) {
        throw generateError("One or more selected categories are not available", 400);
    }
    return categories;
};

const attachCategoryInterests = async (db, userId, categoryIds) => {
    const uniqueIds = normalizeInterestIds(categoryIds);
    await assertCategoriesExist(db, uniqueIds);
    if (uniqueIds.length === 0) return [];
    await db.userInterest.createMany({
        data: uniqueIds.map((categoryId) => ({ userId, categoryId })),
        skipDuplicates: true,
    });
    return uniqueIds;
};

const detachCategoryInterests = async (db, userId, categoryIds = null) => {
    await db.userInterest.deleteMany({
        where: {
            userId,
            ...(categoryIds ? { categoryId: { in: normalizeInterestIds(categoryIds) } } : {}),
        },
    });
};

const findPendingInterestRequest = (db, userId, name) =>
    db.interestRequest.findFirst({
        where: {
            userId,
            status: "PENDING",
            name: { equals: name, mode: "insensitive" },
        },
    });

const notifySupportNewInterestRequest = (tx, request) =>
    notifyRoleUsers(tx, SUPPORT_ROLES, {
        eventKey: `interest-request:${request.id}`,
        type: "INTEREST_REQUEST_CREATED",
        message: `A user requested a new interest category: ${request.name}.`,
        resourceType: "InterestRequest",
        resourceId: request.id,
    });

const createInterestRequest = async (db = prisma, { userId, name, notify = true }) => {
    const normalized = normalizeInterestName(name);
    if (normalized.length < 2) {
        throw generateError("Interest name must be at least 2 characters", 400);
    }

    const existing = await findPendingInterestRequest(db, userId, normalized);
    if (existing) return existing;

    const request = await db.interestRequest.create({
        data: { userId, name: normalized },
    });

    if (notify) {
        await notifySupportNewInterestRequest(db, request);
    }
    return request;
};

const applyRegistrationInterests = async (userId, { categoryIds = [], customInterest = "" }) => {
    const ids = normalizeInterestIds(categoryIds);
    const custom = normalizeInterestName(customInterest);
    if (ids.length === 0 && custom.length === 0) return;

    await prisma.$transaction(async (tx) => {
        await attachCategoryInterests(tx, userId, ids);
        if (custom.length >= 2) {
            await createInterestRequest(tx, { userId, name: custom });
        }
    });
};

const listUserInterests = async (userId, db = prisma) => {
    const [categories, requests] = await Promise.all([
        db.userInterest.findMany({
            where: { userId },
            orderBy: { createdAt: "asc" },
            include: { category: { select: { id: true, name: true } } },
        }),
        db.interestRequest.findMany({
            where: { userId },
            orderBy: { createdAt: "desc" },
            include: {
                category: { select: { id: true, name: true } },
            },
        }),
    ]);

    return {
        categories: categories.map((entry) => ({
            id: entry.category.id,
            name: entry.category.name,
            addedAt: entry.createdAt,
        })),
        requests: requests.map((entry) => ({
            id: entry.id,
            name: entry.name,
            status: entry.status,
            reviewNote: entry.reviewNote,
            category: entry.category ? { id: entry.category.id, name: entry.category.name } : null,
            createdAt: entry.createdAt,
            reviewedAt: entry.reviewedAt,
        })),
    };
};

const replaceUserInterests = async (userId, { categoryIds = [], customInterest = "" }, db = prisma) => {
    const ids = normalizeInterestIds(categoryIds);
    const custom = normalizeInterestName(customInterest);
    await assertCategoriesExist(db, ids);

    const result = await db.$transaction(async (tx) => {
        await tx.userInterest.deleteMany({ where: { userId } });
        if (ids.length > 0) {
            await tx.userInterest.createMany({
                data: ids.map((categoryId) => ({ userId, categoryId })),
                skipDuplicates: true,
            });
        }
        let request = null;
        if (custom.length >= 2) {
            request = await createInterestRequest(tx, { userId, name: custom });
        }
        return { request };
    });

    return result;
};

const listInterestRequests = async ({ status, page = 1, limit = 50, db = prisma } = {}) => {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));
    const where = {
        ...(status && ["PENDING", "APPROVED", "REJECTED"].includes(String(status).toUpperCase())
            ? { status: String(status).toUpperCase() }
            : {}),
    };
    const [items, total] = await Promise.all([
        db.interestRequest.findMany({
            where,
            orderBy: { createdAt: "desc" },
            skip: (safePage - 1) * safeLimit,
            take: safeLimit,
            include: {
                user: { select: { id: true, name: true, email: true, avatarUrl: true } },
                category: { select: { id: true, name: true } },
                reviewedBy: { select: { id: true, name: true } },
            },
        }),
        db.interestRequest.count({ where }),
    ]);
    return { items, page: safePage, limit: safeLimit, total };
};

const reviewInterestRequest = async ({ requestId, action, reviewNote = "", reviewerId }) => {
    const normalizedNote = String(reviewNote ?? "").trim().slice(0, 500) || null;

    return prisma.$transaction(async (tx) => {
        const request = await tx.interestRequest.findUnique({ where: { id: requestId } });
        if (!request) throw generateError("Interest request not found", 404);
        if (request.status !== "PENDING") {
            throw generateError("This interest request was already reviewed", 409);
        }

        const reviewedAt = new Date();

        if (action === "reject") {
            const updated = await tx.interestRequest.update({
                where: { id: request.id },
                data: {
                    status: "REJECTED",
                    reviewNote: normalizedNote,
                    reviewedById: reviewerId,
                    reviewedAt,
                },
            });
            await notifyUserInterestResult(tx, request.userId, {
                eventKey: `interest-request:${request.id}:rejected`,
                type: "INTEREST_REJECTED",
                message: `Your interest request "${request.name}" was not approved.${normalizedNote ? ` Note: ${normalizedNote}` : ""}`,
                resourceType: "InterestRequest",
                resourceId: request.id,
            });
            return updated;
        }

        // approve: reuse an existing active category with the same name when possible
        const existing = await tx.materialCategory.findFirst({
            where: { name: { equals: request.name, mode: "insensitive" }, isActive: true },
            select: { id: true, name: true },
        });

        let category = existing;
        if (!category) {
            category = await tx.materialCategory.create({
                data: {
                    name: request.name,
                    eligibility: "ALLOWED",
                    isActive: true,
                },
                select: { id: true, name: true },
            });
        }

        await tx.userInterest.upsert({
            where: {
                userId_categoryId: { userId: request.userId, categoryId: category.id },
            },
            create: { userId: request.userId, categoryId: category.id },
            update: {},
        });

        const updated = await tx.interestRequest.update({
            where: { id: request.id },
            data: {
                status: "APPROVED",
                categoryId: category.id,
                reviewNote: normalizedNote,
                reviewedById: reviewerId,
                reviewedAt,
            },
        });

        await notifyUserInterestResult(tx, request.userId, {
            eventKey: `interest-request:${request.id}:approved`,
            type: "INTEREST_APPROVED",
            message: `Your interest "${category.name}" was approved and added to the marketplace categories.`,
            resourceType: "InterestRequest",
            resourceId: request.id,
        });

        return updated;
    });
};

const notifyUserInterestResult = (tx, userId, notification) =>
    notifyUser(tx, userId, notification);

export {
    applyRegistrationInterests,
    attachCategoryInterests,
    createInterestRequest,
    detachCategoryInterests,
    listInterestRequests,
    listUserInterests,
    normalizeInterestIds,
    normalizeInterestName,
    replaceUserInterests,
    reviewInterestRequest,
};
