import { prisma } from "../../config/db.js";
import generateError from "../../utils/generate.error.js";
import { resolveOrderDispute } from "../auction/order.service.js";
import { getPlatformWallet } from "../auction/platform.company.service.js";
import {
    cancelAuctionInTransaction,
    INITIAL_SCHEDULE_DELAY_MS,
} from "../auction/auction.lifecycle.service.js";
import { notifySiteAdmins, writeAdminAudit } from "./admin.audit.service.js";
import { notifyCompanyMembers } from "../notifications/user.notification.service.js";
import { notifyInterestedUsers } from "../notifications/listing.interest.notification.service.js";
import { normalizeMoney } from "../auction/money.js";
import { DEFAULT_RATE_KEY } from "../shipping/shipping.fee.service.js";

const pageArgs = (page, limit) => {
    const currentPage = page === undefined ? 1 : Number(page);
    const pageSize = limit === undefined ? 20 : Number(limit);
    if (!Number.isInteger(currentPage) || currentPage < 1) {
        throw generateError("page must be a positive integer", 400);
    }
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
        throw generateError("limit must be an integer between 1 and 100", 400);
    }
    return {
        page: currentPage,
        limit: pageSize,
        skip: (currentPage - 1) * pageSize,
    };
};

const paginated = (items, total, page, limit) => ({ items, total, page, limit });

const getAdminDashboard = async (db = prisma) => {
    const [
        users,
        activeUsers,
        companies,
        listings,
        orders,
        pendingVerification,
        pendingListings,
        auctions,
        previewRequests,
        activeAuctions,
        escrowOrders,
        openDisputes,
        walletTotals,
        purchasedSpx,
        recentActivity,
    ] = await Promise.all([
        db.user.count(),
        db.user.count({ where: { status: "ACTIVE" } }),
        db.company.count(),
        db.listing.count(),
        db.order.count(),
        db.company.count({ where: { verificationStatus: "PENDING" } }),
        db.listing.count({ where: { status: { in: ["PENDING_AI_REVIEW", "PENDING_MANUAL_REVIEW"] } } }),
        db.auction.count(),
        db.inspectionRequest.count(),
        db.auction.count({ where: { status: "ACTIVE" } }),
        db.order.count({ where: { status: { in: ["AWAITING_PAYMENT", "ESCROW", "DISPUTED"] } } }),
        db.orderDispute.count({ where: { status: "OPEN" } }),
        db.wallet.aggregate({ _sum: { balance: true, lockedBalance: true } }),
        db.coinPurchase.aggregate({
            where: { status: "PAID" },
            _sum: { spxAmount: true },
        }),
        db.adminAuditLog.findMany({
            include: { actor: { select: { id: true, name: true, email: true } } },
            orderBy: { createdAt: "desc" },
            take: 20,
        }),
    ]);

    return {
        totals: {
            users,
            activeUsers,
            companies,
            listings,
            orders,
            pendingVerification,
            pendingListings,
            auctions,
            previewRequests,
            activeAuctions,
            escrowOrders,
            openDisputes,
        },
        walletBalances: {
            available: walletTotals._sum.balance || "0",
            escrowLocked: walletTotals._sum.lockedBalance || "0",
        },
        totalSpxPurchased: purchasedSpx._sum.spxAmount || "0",
        recentActivity,
    };
};

const getAdminFinance = async (db = prisma) => {
    const { company: platformCompany, wallet: platformWallet } = await getPlatformWallet(db);

    const [orderCommission, transferFees, escrowOrders, recentFees] = await Promise.all([
        db.walletTransaction.aggregate({
            where: { walletId: platformWallet.id, type: "PLATFORM_FEE" },
            _sum: { amount: true },
            _count: { _all: true },
        }),
        db.walletTransaction.aggregate({
            where: { walletId: platformWallet.id, type: "TRANSFER_FEE" },
            _sum: { amount: true },
            _count: { _all: true },
        }),
        db.order.aggregate({
            where: { status: { in: ["ESCROW", "DISPUTED"] } },
            _sum: { escrowAmount: true },
            _count: { _all: true },
        }),
        db.walletTransaction.findMany({
            where: {
                walletId: platformWallet.id,
                type: { in: ["PLATFORM_FEE", "TRANSFER_FEE"] },
            },
            include: {
                order: { select: { id: true, listing: { select: { id: true, title: true } } } },
                actor: { select: { id: true, name: true } },
            },
            orderBy: { createdAt: "desc" },
            take: 20,
        }),
    ]);

    const commission = orderCommission._sum.amount || 0;
    const fees = transferFees._sum.amount || 0;

    return {
        platformCompany: { id: platformCompany.id, name: platformCompany.name },
        earnings: {
            orderCommission: commission,
            orderCommissionCount: orderCommission._count._all,
            transferFees: fees,
            transferFeesCount: transferFees._count._all,
            total: Number(commission) + Number(fees),
        },
        escrow: {
            lockedBalance: platformWallet.lockedBalance,
            ordersCount: escrowOrders._count._all,
            ordersAmount: escrowOrders._sum.escrowAmount || 0,
        },
        wallet: {
            balance: platformWallet.balance,
            lockedBalance: platformWallet.lockedBalance,
        },
        recentFees,
    };
};

const listAdminUsers = async ({ q, status, role, page, limit, db = prisma }) => {
    const pagination = pageArgs(page, limit);
    const where = {
        ...(status && { status }),
        ...(role && { roles: { some: { name: role } } }),
        ...(q && {
            OR: [
                { name: { contains: q, mode: "insensitive" } },
                { email: { contains: q, mode: "insensitive" } },
                { phone: { contains: q, mode: "insensitive" } },
            ],
        }),
    };
    const [items, total] = await Promise.all([
        db.user.findMany({
            where,
            select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                status: true,
                createdAt: true,
                updatedAt: true,
                company: { select: { id: true, name: true, isPlatformAccount: true } },
                roles: { select: { name: true } },
            },
            orderBy: { createdAt: "desc" },
            skip: pagination.skip,
            take: pagination.limit,
        }),
        db.user.count({ where }),
    ]);

    return paginated(items, total, pagination.page, pagination.limit);
};

const getAdminUser = async ({ userId, db = prisma }) => {
    const user = await db.user.findUnique({
        where: { id: userId },
        select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            status: true,
            createdAt: true,
            updatedAt: true,
            company: {
                select: {
                    id: true,
                    name: true,
                    email: true,
                    verificationStatus: true,
                    isPlatformAccount: true,
                },
            },
            roles: { select: { name: true } },
            _count: {
                select: {
                    createdListings: true,
                    bids: true,
                    auctionDeposits: true,
                    coinPurchases: true,
                },
            },
        },
    });
    if (!user) {
        throw generateError("User not found", 404);
    }
    return user;
};

const updateAdminUserStatus = async ({ targetUserId, actorId, status, db = prisma }) => {
    if (!["ACTIVE", "INACTIVE"].includes(status)) {
        throw generateError("User status must be ACTIVE or INACTIVE", 400);
    }

    return db.$transaction(async (tx) => {
        const target = await tx.user.findUnique({
            where: { id: targetUserId },
            include: { roles: { select: { name: true } } },
        });
        if (!target) {
            throw generateError("User not found", 404);
        }
        if (target.status === status) {
            return { user: target, duplicate: true };
        }
        if (targetUserId === actorId && status === "INACTIVE") {
            throw generateError("You cannot deactivate your own account", 409);
        }

        if (
            target.status === "ACTIVE" &&
            status === "INACTIVE" &&
            target.roles.some((role) => role.name === "SITE_ADMIN")
        ) {
            await tx.$queryRaw`SELECT pg_advisory_xact_lock(832741, 1)`;
            const activeAdmins = await tx.user.count({
                where: {
                    status: "ACTIVE",
                    roles: { some: { name: "SITE_ADMIN" } },
                },
            });
            if (activeAdmins <= 1) {
                throw generateError("The last active SITE_ADMIN cannot be deactivated", 409);
            }
        }

        const updated = await tx.user.update({
            where: { id: targetUserId },
            data: {
                status,
                ...(status === "INACTIVE" && { refreshToken: null }),
            },
            select: {
                id: true,
                name: true,
                email: true,
                status: true,
                roles: { select: { name: true } },
            },
        });

        await writeAdminAudit(tx, {
            actorId,
            action: "USER_STATUS_UPDATED",
            resourceType: "User",
            resourceId: targetUserId,
            details: { previousStatus: target.status, status },
        });
        return { user: updated, duplicate: false };
    });
};

const listAdminCompanies = async ({ q, verificationStatus, page, limit, db = prisma }) => {
    const pagination = pageArgs(page, limit);
    const where = {
        ...(verificationStatus && { verificationStatus }),
        ...(q && {
            OR: [
                { name: { contains: q, mode: "insensitive" } },
                { email: { contains: q, mode: "insensitive" } },
                { phone: { contains: q, mode: "insensitive" } },
            ],
        }),
    };
    const [items, total] = await Promise.all([
        db.company.findMany({
            where,
            select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                country: true,
                city: true,
                status: true,
                verificationStatus: true,
                isPlatformAccount: true,
                createdAt: true,
                _count: { select: { users: true, listings: true, documents: true } },
            },
            orderBy: { createdAt: "desc" },
            skip: pagination.skip,
            take: pagination.limit,
        }),
        db.company.count({ where }),
    ]);

    const companyIds = items.map((item) => item.id);
    const auctionCounts = companyIds.length
        ? await db.listing.groupBy({
              by: ["companyId"],
              where: { companyId: { in: companyIds }, auction: { isNot: null } },
              _count: { _all: true },
          })
        : [];
    const auctionsByCompany = new Map(
        auctionCounts.map((row) => [row.companyId, row._count._all])
    );
    for (const item of items) {
        item.auctionCount = auctionsByCompany.get(item.id) ?? 0;
    }

    return paginated(items, total, pagination.page, pagination.limit);
};

const getAdminCompany = async ({ companyId, db = prisma }) => {
    const company = await db.company.findUnique({
        where: { id: companyId },
        include: {
            documents: { orderBy: { createdAt: "desc" } },
            users: {
                select: {
                    id: true,
                    name: true,
                    email: true,
                    status: true,
                    roles: { select: { name: true } },
                },
                orderBy: { createdAt: "desc" },
            },
            listings: {
                select: {
                    id: true,
                    title: true,
                    status: true,
                    salesMethod: true,
                    price: true,
                    availableQuantity: true,
                    unit: true,
                    createdAt: true,
                    auction: { select: { id: true, status: true, endsAt: true } },
                },
                orderBy: { createdAt: "desc" },
            },
            wallet: {
                select: { id: true, balance: true, lockedBalance: true, updatedAt: true },
            },
            _count: {
                select: {
                    listings: true,
                    auctionDeposits: true,
                    bids: true,
                    coinPurchases: true,
                },
            },
        },
    });
    if (!company) {
        throw generateError("Company not found", 404);
    }
    return company;
};

const reviewCompanyVerification = async ({
    companyId,
    actorId,
    decision,
    reason,
    db = prisma,
}) => {
    if (!["APPROVE", "REJECT"].includes(decision)) {
        throw generateError("Decision must be APPROVE or REJECT", 400);
    }
    if (decision === "REJECT" && !reason?.trim()) {
        throw generateError("A rejection reason is required", 400);
    }
    if (decision === "REJECT" && reason.trim().length > 1000) {
        throw generateError("The rejection reason must be 1000 characters or fewer", 400);
    }

    return db.$transaction(async (tx) => {
        const company = await tx.company.findUnique({
            where: { id: companyId },
            include: { documents: true },
        });
        if (!company) {
            throw generateError("Company not found", 404);
        }
        if (company.isPlatformAccount) {
            throw generateError("Platform company verification cannot be changed here", 409);
        }
        if (company.verificationStatus !== "PENDING") {
            throw generateError("Only a pending verification request can be reviewed", 409);
        }

        if (decision === "APPROVE") {
            const requiredTypes = new Set(["COMMERCIAL_REGISTRATION", "TAX_REGISTRATION"]);
            if (
                company.documents.length < requiredTypes.size ||
                [...requiredTypes].some((type) =>
                    !company.documents.some((document) =>
                        document.documentType === type &&
                        ["PENDING", "APPROVED"].includes(document.status)
                    )
                )
            ) {
                throw generateError("Both required company documents must be submitted before approval", 409);
            }
        }

        const nextStatus = decision === "APPROVE" ? "VERIFIED" : "REJECTED";
        const documentStatus = decision === "APPROVE" ? "APPROVED" : "REJECTED";
        const now = new Date();
        await tx.company.update({
            where: { id: companyId },
            data: {
                verificationStatus: nextStatus,
                status: decision === "APPROVE" ? "verified" : "rejected",
            },
        });
        await tx.companyDocument.updateMany({
            where: { companyId },
            data: {
                status: documentStatus,
                reviewedAt: now,
                reviewedByAdminId: actorId,
                reviewedById: null,
                reviewNotes: decision === "REJECT" ? reason.trim() : null,
            },
        });

        await writeAdminAudit(tx, {
            actorId,
            action: decision === "APPROVE"
                ? "COMPANY_VERIFICATION_APPROVED"
                : "COMPANY_VERIFICATION_REJECTED",
            resourceType: "Company",
            resourceId: companyId,
            reason: decision === "REJECT" ? reason.trim() : undefined,
            details: {
                previousStatus: company.verificationStatus,
                status: nextStatus,
            },
        });
        await notifyCompanyMembers(tx, companyId, {
            eventKey: `company-verification:${companyId}:${nextStatus}:${now.getTime()}`,
            type: "COMPANY_VERIFICATION_UPDATED",
            message: decision === "APPROVE"
                ? "Your company verification was approved."
                : "Your company verification was rejected.",
            resourceType: "Company",
            resourceId: companyId,
            payload: { status: nextStatus, ...(decision === "REJECT" && { reason: reason.trim() }) },
        });
        return tx.company.findUnique({
            where: { id: companyId },
            include: { documents: true },
        });
    });
};

const listAdminListings = async ({ q, status, salesMethod, page, limit, db = prisma }) => {
    const pagination = pageArgs(page, limit);
    const where = {
        ...(status && { status }),
        ...(salesMethod && { salesMethod }),
        ...(q && { title: { contains: q, mode: "insensitive" } }),
    };
    const [items, total] = await Promise.all([
        db.listing.findMany({
            where,
            include: {
                company: { select: { id: true, name: true } },
                category: { select: { id: true, name: true } },
                auction: { select: { id: true, status: true, startsAt: true, endsAt: true } },
                _count: { select: { purchaseRequests: true, reviews: true } },
            },
            orderBy: { createdAt: "desc" },
            skip: pagination.skip,
            take: pagination.limit,
        }),
        db.listing.count({ where }),
    ]);
    return paginated(items, total, pagination.page, pagination.limit);
};

const getAdminListing = async ({ listingId, db = prisma }) => {
    const listing = await db.listing.findUnique({
        where: { id: listingId },
        include: {
            company: { select: { id: true, name: true, email: true, verificationStatus: true } },
            category: true,
            media: { orderBy: { displayOrder: "asc" } },
            documents: true,
            reviews: { orderBy: { createdAt: "desc" } },
            auction: {
                include: {
                    bids: { orderBy: [{ amount: "desc" }, { createdAt: "asc" }], take: 20 },
                    deposits: { select: { id: true, companyId: true, amount: true, status: true } },
                },
            },
        },
    });
    if (!listing) {
        throw generateError("Listing not found", 404);
    }
    return listing;
};

const reviewListing = async ({
    listingId,
    actorId,
    decision,
    reason,
    reviewerType = "ADMIN",
    requireManualReview = false,
    allowAuctionCancellation = true,
    db = prisma,
}) => {
    const allowedDecisions = reviewerType === "SUPPORT"
        ? ["APPROVE", "REJECT", "REQUEST_CHANGES"]
        : ["APPROVE", "REJECT"];
    if (!allowedDecisions.includes(decision)) {
        throw generateError(
            `Decision must be ${allowedDecisions.join(" or ")}`,
            400
        );
    }
    if (
        ["REJECT", "REQUEST_CHANGES"].includes(decision) &&
        !reason?.trim()
    ) {
        throw generateError("A rejection reason is required", 400);
    }

    return db.$transaction(async (tx) => {
        const listing = await tx.listing.findUnique({
            where: { id: listingId },
            include: { auction: true },
        });
        if (!listing) {
            throw generateError("Listing not found", 404);
        }
        if (["SOLD", "ARCHIVED"].includes(listing.status)) {
            throw generateError("Sold or archived listings cannot be reviewed", 409);
        }
        if (requireManualReview && listing.status !== "PENDING_MANUAL_REVIEW") {
            throw generateError(
                "Only AI-escalated listings in manual review can be handled here",
                409
            );
        }

        if (
            decision === "REJECT" &&
            listing.auction &&
            !["CANCELLED", "NO_SALE"].includes(listing.auction.status)
        ) {
            if (!allowAuctionCancellation) {
                throw generateError(
                    "Listing rejection with an active auction must be escalated to SITE_ADMIN",
                    409
                );
            }
            await cancelAuctionInTransaction(tx, {
                auctionId: listing.auction.id,
                reason: reason.trim(),
                actorUserId: actorId,
            });
        }

        const status =
            decision === "APPROVE"
                ? "PUBLISHED"
                : decision === "REJECT"
                    ? "REJECTED"
                    : "PAUSED";
        const publishedAt = decision === "APPROVE" ? new Date() : null;
        const updated = await tx.listing.update({
            where: { id: listingId },
            data: {
                status,
                publishedAt,
            },
        });
        if (publishedAt && listing.auction?.status === "SCHEDULED") {
            const startsAt = new Date(publishedAt.getTime() + INITIAL_SCHEDULE_DELAY_MS);
            await tx.auction.update({
                where: { id: listing.auction.id },
                data: { startsAt, endsAt: null, originalEndsAt: null },
            });
        }
        const review = await tx.listingReview.create({
            data: {
                listingId,
                type: "MANUAL",
                status: decision === "APPROVE"
                    ? "PASSED"
                    : decision === "REJECT"
                        ? "REJECTED"
                        : "NEEDS_CHANGES",
                reason: ["REJECT", "REQUEST_CHANGES"].includes(decision)
                    ? reason.trim()
                    : null,
                findings: reason?.trim() || null,
                ...(reviewerType === "SUPPORT"
                    ? { reviewerSupportId: actorId }
                    : { reviewerAdminId: actorId }),
            },
        });
        await writeAdminAudit(tx, {
            actorId,
            action: reviewerType === "SUPPORT"
                ? `SUPPORT_LISTING_${decision}`
                : decision === "APPROVE"
                    ? "LISTING_APPROVED"
                    : "LISTING_REJECTED",
            resourceType: "Listing",
            resourceId: listingId,
            reason: ["REJECT", "REQUEST_CHANGES"].includes(decision)
                ? reason.trim()
                : undefined,
            details: { previousStatus: listing.status, status },
        });
        await notifyCompanyMembers(tx, listing.companyId, {
            eventKey: `listing-review:${review.id}`,
            type: "LISTING_REVIEW_UPDATED",
            message: decision === "APPROVE"
                ? "Your listing was approved and published."
                : decision === "REJECT"
                    ? "Your listing was rejected."
                    : "Your listing needs changes before it can be published.",
            resourceType: "Listing",
            resourceId: listingId,
            payload: {
                status,
                ...(reason?.trim() && { reason: reason.trim() }),
            },
        });
        // Buyers whose saved interests match this listing hear about it once it is live. Same
        // transaction as the status change, so a rolled-back publish leaves no notification.
        if (publishedAt) {
            await notifyInterestedUsers(tx, updated);
        }
        return updated;
    });
};

const listAdminAuctions = async ({ status, page, limit, db = prisma }) => {
    const pagination = pageArgs(page, limit);
    const where = status ? { status } : {};
    const [items, total] = await Promise.all([
        db.auction.findMany({
            where,
            include: {
                listing: { select: { id: true, title: true, status: true, company: { select: { id: true, name: true } } } },
                winnerBid: { select: { id: true, amount: true, company: { select: { id: true, name: true } } } },
                offeredToBid: { select: { id: true, amount: true, company: { select: { id: true, name: true } } } },
                _count: { select: { bids: true, deposits: true } },
            },
            orderBy: { createdAt: "desc" },
            skip: pagination.skip,
            take: pagination.limit,
        }),
        db.auction.count({ where }),
    ]);
    return paginated(items, total, pagination.page, pagination.limit);
};

const cancelAdminAuction = async ({ auctionId, actorId, reason, db = prisma }) => {
    if (!reason?.trim()) {
        throw generateError("A cancellation reason is required", 400);
    }

    return db.$transaction(async (tx) => {
        const previous = await tx.auction.findUnique({
            where: { id: auctionId },
            select: { status: true },
        });
        if (!previous) {
            throw generateError("Auction not found", 404);
        }
        const result = await cancelAuctionInTransaction(tx, {
            auctionId,
            actorUserId: actorId,
            reason: reason.trim(),
        });
        if (!result.duplicate) {
            await writeAdminAudit(tx, {
                actorId,
                action: "AUCTION_CANCELLED",
                resourceType: "Auction",
                resourceId: auctionId,
                reason: reason.trim(),
                details: { previousStatus: previous.status },
            });
        }
        return result;
    });
};

const REQUEST_STATUS_VALUES = new Set([
    "PENDING",
    "APPROVED",
    "PAID",
    "REJECTED",
    "CANCELLED",
    "EXPIRED",
    "PRICE_CHANGE_PENDING",
]);

const listAdminPurchaseRequests = async ({ status, q, page, limit, db = prisma }) => {
    if (status && !REQUEST_STATUS_VALUES.has(status)) {
        throw generateError("Invalid purchase request status", 400);
    }
    const pagination = pageArgs(page, limit);
    const where = {
        ...(status && { status }),
        ...(q && {
            OR: [
                { listing: { title: { contains: q, mode: "insensitive" } } },
                { buyerCompany: { name: { contains: q, mode: "insensitive" } } },
                { buyerUser: { name: { contains: q, mode: "insensitive" } } },
                { buyerUser: { email: { contains: q, mode: "insensitive" } } },
            ],
        }),
    };
    const [items, total] = await Promise.all([
        db.purchaseRequest.findMany({
            where,
            include: {
                listing: {
                    select: {
                        id: true,
                        title: true,
                        unit: true,
                        price: true,
                        company: { select: { id: true, name: true } },
                    },
                },
                buyerCompany: { select: { id: true, name: true } },
                buyerUser: { select: { id: true, name: true, email: true } },
                order: { select: { id: true, status: true, amount: true, paidAt: true } },
            },
            orderBy: { createdAt: "desc" },
            skip: pagination.skip,
            take: pagination.limit,
        }),
        db.purchaseRequest.count({ where }),
    ]);
    return paginated(items, total, pagination.page, pagination.limit);
};

const ACTIVE_AUCTION_STATUSES = [
    "SCHEDULED",
    "ACTIVE",
    "ENDED",
    "AWAITING_WINNER_PAYMENT",
    "OFFERED_TO_SECOND_BIDDER",
];

const removeAdminListing = async ({ listingId, actorId, reason, db = prisma }) => {
    const trimmedReason = reason?.trim();
    if (!trimmedReason) {
        throw generateError("A removal reason is required", 400);
    }

    return db.$transaction(async (tx) => {
        const listing = await tx.listing.findUnique({
            where: { id: listingId },
            include: { auction: { select: { id: true, status: true } } },
        });
        if (!listing) {
            throw generateError("Listing not found", 404);
        }
        if (["SOLD", "ARCHIVED"].includes(listing.status)) {
            throw generateError("Sold or archived listings cannot be removed", 409);
        }

        if (listing.auction && ACTIVE_AUCTION_STATUSES.includes(listing.auction.status)) {
            await cancelAuctionInTransaction(tx, {
                auctionId: listing.auction.id,
                reason: trimmedReason,
                actorUserId: actorId,
            });
        }

        const updated = await tx.listing.update({
            where: { id: listingId },
            data: { status: "ARCHIVED" },
        });

        await writeAdminAudit(tx, {
            actorId,
            action: "LISTING_REMOVED",
            resourceType: "Listing",
            resourceId: listingId,
            reason: trimmedReason,
            details: { previousStatus: listing.status },
        });
        await notifyCompanyMembers(tx, listing.companyId, {
            eventKey: `listing-removed:${listingId}:${Date.now()}`,
            type: "LISTING_REVIEW_UPDATED",
            message: "Your listing was removed by the platform team.",
            resourceType: "Listing",
            resourceId: listingId,
            payload: { status: "ARCHIVED", reason: trimmedReason },
        });
        return updated;
    });
};

const listAdminOrders = async ({ status, page, limit, db = prisma }) => {
    const pagination = pageArgs(page, limit);
    const where = status ? { status } : {};
    const [items, total] = await Promise.all([
        db.order.findMany({
            where,
            include: {
                listing: { select: { id: true, title: true } },
                buyerCompany: { select: { id: true, name: true } },
                sellerCompany: { select: { id: true, name: true } },
                dispute: true,
            },
            orderBy: { createdAt: "desc" },
            skip: pagination.skip,
            take: pagination.limit,
        }),
        db.order.count({ where }),
    ]);
    return paginated(items, total, pagination.page, pagination.limit);
};

const getAdminOrder = async ({ orderId, db = prisma }) => {
    const order = await db.order.findUnique({
        where: { id: orderId },
        include: {
            listing: true,
            auction: true,
            winningBid: { include: { user: { select: { id: true, name: true } } } },
            buyerCompany: { select: { id: true, name: true, email: true } },
            sellerCompany: { select: { id: true, name: true, email: true } },
            buyer: { select: { id: true, name: true, email: true } },
            dispute: true,
            walletTransactions: { orderBy: { createdAt: "asc" } },
        },
    });
    if (!order) {
        throw generateError("Order not found", 404);
    }
    return order;
};

const listAdminDisputes = async ({ status, page, limit, db = prisma }) => {
    const pagination = pageArgs(page, limit);
    const where = status ? { status } : {};
    const [items, total] = await Promise.all([
        db.orderDispute.findMany({
            where,
            include: {
                order: {
                    select: {
                        id: true,
                        amount: true,
                        escrowAmount: true,
                        status: true,
                        escrowReleaseAt: true,
                        listing: { select: { id: true, title: true } },
                        buyerCompany: { select: { id: true, name: true } },
                        sellerCompany: { select: { id: true, name: true } },
                    },
                },
                openedBy: { select: { id: true, name: true, email: true } },
                openedByCompany: { select: { id: true, name: true } },
            },
            orderBy: { createdAt: "desc" },
            skip: pagination.skip,
            take: pagination.limit,
        }),
        db.orderDispute.count({ where }),
    ]);
    return paginated(items, total, pagination.page, pagination.limit);
};

const resolveAdminDispute = async ({
    disputeId,
    actorId,
    resolution,
    reason,
    db = prisma,
}) => {
    if (!reason?.trim()) {
        throw generateError("A resolution reason is required", 400);
    }
    return db.$transaction((tx) =>
        resolveOrderDispute(tx, {
            disputeId,
            actorId,
            resolution,
            resolutionReason: reason.trim(),
        })
    );
};

const listAdminWallets = async ({ q, page, limit, db = prisma }) => {
    const pagination = pageArgs(page, limit);
    const where = q
        ? { company: { OR: [
            { name: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
        ] } }
        : {};
    const [items, total] = await Promise.all([
        db.wallet.findMany({
            where,
            include: {
                company: { select: { id: true, name: true, email: true, isPlatformAccount: true } },
                _count: { select: { transactions: true } },
            },
            orderBy: { updatedAt: "desc" },
            skip: pagination.skip,
            take: pagination.limit,
        }),
        db.wallet.count({ where }),
    ]);
    return paginated(items, total, pagination.page, pagination.limit);
};

const listWalletTransactions = async ({
    companyId,
    type,
    page,
    limit,
    db = prisma,
}) => {
    const pagination = pageArgs(page, limit);
    const where = {
        ...(type && { type }),
        ...(companyId && { wallet: { companyId } }),
    };
    const [items, total] = await Promise.all([
        db.walletTransaction.findMany({
            where,
            include: {
                wallet: {
                    select: {
                        id: true,
                        companyId: true,
                        company: { select: { id: true, name: true } },
                    },
                },
                coinPurchase: { select: { id: true, status: true } },
                auctionDeposit: { select: { id: true, auctionId: true, status: true } },
                order: { select: { id: true, status: true } },
                actor: { select: { id: true, name: true } },
            },
            orderBy: { createdAt: "desc" },
            skip: pagination.skip,
            take: pagination.limit,
        }),
        db.walletTransaction.count({ where }),
    ]);
    return paginated(items, total, pagination.page, pagination.limit);
};

const listAdminAuditLogs = async ({ action, resourceType, page, limit, db = prisma }) => {
    const pagination = pageArgs(page, limit);
    const where = {
        ...(action && { action }),
        ...(resourceType && { resourceType }),
    };
    const [items, total] = await Promise.all([
        db.adminAuditLog.findMany({
            where,
            include: { actor: { select: { id: true, name: true, email: true } } },
            orderBy: { createdAt: "desc" },
            skip: pagination.skip,
            take: pagination.limit,
        }),
        db.adminAuditLog.count({ where }),
    ]);
    return paginated(items, total, pagination.page, pagination.limit);
};

const listAdminNotifications = async ({ userId, unreadOnly, page, limit, db = prisma }) => {
    const pagination = pageArgs(page, limit);
    const where = {
        userId,
        deletedAt: null,
        ...(unreadOnly && { readAt: null }),
    };
    const [items, totalCount, unreadCount, readCount] = await Promise.all([
        db.adminNotification.findMany({
            where,
            orderBy: { createdAt: "desc" },
            skip: pagination.skip,
            take: pagination.limit,
        }),
        db.adminNotification.count({ where }),
        db.adminNotification.count({ where: { userId, deletedAt: null, readAt: null } }),
        db.adminNotification.count({ where: { userId, deletedAt: null, readAt: { not: null } } }),
    ]);
    return {
        ...paginated(items, totalCount, pagination.page, pagination.limit),
        totalCount,
        unreadCount,
        readCount,
    };
};

const markAdminNotificationRead = async ({ notificationId, userId, db = prisma }) => {
    const updated = await db.adminNotification.updateMany({
        where: { id: notificationId, userId, deletedAt: null, readAt: null },
        data: { readAt: new Date() },
    });
    if (updated.count === 0) {
        const notification = await db.adminNotification.findFirst({
            where: { id: notificationId, userId, deletedAt: null },
        });
        if (!notification) {
            throw generateError("Notification not found", 404);
        }
        return notification;
    }
    return db.adminNotification.findFirst({
        where: { id: notificationId, userId, deletedAt: null },
    });
};

const markAllAdminNotificationsRead = async ({ userId, db = prisma }) => {
    const result = await db.adminNotification.updateMany({
        where: { userId, deletedAt: null, readAt: null },
        data: { readAt: new Date() },
    });
    return { updatedCount: result.count };
};

const deleteAdminNotification = async ({ notificationId, userId, db = prisma }) => {
    const result = await db.adminNotification.updateMany({
        where: { id: notificationId, userId, deletedAt: null },
        data: { deletedAt: new Date() },
    });
    if (result.count === 0) {
        let notification = null;
        if (db.adminNotification.findFirst) {
            notification = await db.adminNotification.findFirst({
                where: { id: notificationId, userId, deletedAt: null },
            });
        } else if (db.adminNotification.findUnique) {
            notification = await db.adminNotification.findUnique({
                where: { id: notificationId },
            });
            if (notification && (notification.userId !== userId || notification.deletedAt)) {
                notification = null;
            }
        }
        if (!notification) throw generateError("Notification not found", 404);
    }
    return { id: notificationId, deleted: true };
};

const listInspectionRequests = async ({ status, page, limit, db = prisma }) => {
    const pagination = pageArgs(page, limit);
    const where = status ? { status } : {};
    const [items, total] = await Promise.all([
        db.inspectionRequest.findMany({
            where,
            include: {
                auction: { include: { listing: { select: { id: true, title: true } } } },
                company: { select: { id: true, name: true } },
                requester: { select: { id: true, name: true, email: true } },
                assignedTo: { select: { id: true, name: true, email: true } },
            },
            orderBy: { createdAt: "desc" },
            skip: pagination.skip,
            take: pagination.limit,
        }),
        db.inspectionRequest.count({ where }),
    ]);
    return paginated(items, total, pagination.page, pagination.limit);
};

const assignInspection = async ({
    inspectionId,
    assigneeId,
    actorId,
    scheduledAt,
    db = prisma,
}) => db.$transaction(async (tx) => {
    const inspection = await tx.inspectionRequest.findUnique({ where: { id: inspectionId } });
    if (!inspection) {
        throw generateError("Inspection request not found", 404);
    }
    if (inspection.paymentStatus !== "PAID" || inspection.status === "CANCELLED") {
        throw generateError("Only paid and active inspection requests can be assigned", 409);
    }

    const assignee = await tx.user.findUnique({
        where: { id: assigneeId },
        include: { roles: { select: { name: true } } },
    });
    if (
        !assignee ||
        assignee.status !== "ACTIVE" ||
        !assignee.roles.some((role) => role.name === "SUPPORT_TEAM")
    ) {
        throw generateError("Assignee must be an active SUPPORT_TEAM user", 400);
    }

    const updated = await tx.inspectionRequest.update({
        where: { id: inspectionId },
        data: {
            assignedToId: assigneeId,
            assignedById: actorId,
            status: "ASSIGNED",
            ...(scheduledAt && { scheduledAt: new Date(scheduledAt) }),
        },
    });
    await writeAdminAudit(tx, {
        actorId,
        action: "INSPECTION_ASSIGNED",
        resourceType: "InspectionRequest",
        resourceId: inspectionId,
        details: { assigneeId, scheduledAt: scheduledAt || null },
    });
    return updated;
});

const updateInspectionReport = async ({
    inspectionId,
    actorId,
    result,
    internalNotes,
    db = prisma,
}) => db.$transaction(async (tx) => {
    const inspection = await tx.inspectionRequest.findUnique({ where: { id: inspectionId } });
    if (!inspection) {
        throw generateError("Inspection request not found", 404);
    }
    if (
        inspection.paymentStatus !== "PAID" ||
        !["ASSIGNED", "IN_PROGRESS"].includes(inspection.status)
    ) {
        throw generateError("Inspection must be paid and assigned before completing its report", 409);
    }

    const updated = await tx.inspectionRequest.update({
        where: { id: inspectionId },
        data: {
            status: "COMPLETED",
            completedAt: new Date(),
            result: result.trim(),
            ...(internalNotes !== undefined && { internalNotes }),
        },
    });
    await writeAdminAudit(tx, {
        actorId,
        action: "INSPECTION_REPORT_COMPLETED",
        resourceType: "InspectionRequest",
        resourceId: inspectionId,
        details: { status: "COMPLETED" },
    });
    return updated;
});

const SHIPPING_STATUSES = new Set(["NOT_STARTED", "PROCESSING", "SHIPPED", "DELIVERED"]);

const listPlatformShippingOrders = async ({ shippingStatus, page, limit, db = prisma }) => {
    if (shippingStatus && !SHIPPING_STATUSES.has(shippingStatus)) {
        throw generateError("Invalid shipping status", 400);
    }
    const pagination = pageArgs(page, limit);
    const where = {
        listing: { shippingResponsibility: "PLATFORM" },
        status: { notIn: ["CANCELLED", "REFUNDED"] },
        ...(shippingStatus ? { shippingStatus } : {}),
    };
    const [items, total] = await Promise.all([
        db.order.findMany({
            where,
            include: {
                listing: {
                    select: {
                        id: true,
                        title: true,
                        governorate: true,
                        city: true,
                        unit: true,
                    },
                },
                buyerCompany: { select: { id: true, name: true, city: true, country: true } },
                sellerCompany: { select: { id: true, name: true } },
            },
            orderBy: { createdAt: "desc" },
            skip: pagination.skip,
            take: pagination.limit,
        }),
        db.order.count({ where }),
    ]);
    return paginated(items, total, pagination.page, pagination.limit);
};

const listShippingRates = async ({ db = prisma }) =>
    db.shippingRate.findMany({ orderBy: { country: "asc" } });

const upsertShippingRate = async ({ country, fee, db = prisma }) => {
    const key = typeof country === "string" ? country.trim() : "";
    if (!key || key.length > 80) {
        throw generateError("A valid country or region name is required", 400);
    }
    if (key !== DEFAULT_RATE_KEY && !/^[A-Za-z\u0600-\u06FF\s-]+$/.test(key)) {
        throw generateError("Invalid country or region name", 400);
    }
    const amount = normalizeMoney(fee, "Shipping fee");
    return db.shippingRate.upsert({
        where: { country: key },
        create: { country: key, fee: amount },
        update: { fee: amount },
    });
};

export {
    assignInspection,
    cancelAdminAuction,
    deleteAdminNotification,
    getAdminCompany,
    getAdminDashboard,
    getAdminFinance,
    getAdminListing,
    getAdminOrder,
    getAdminUser,
    listAdminAuditLogs,
    listAdminAuctions,
    listAdminCompanies,
    listAdminDisputes,
    listAdminListings,
    listAdminNotifications,
    listAdminOrders,
    listAdminPurchaseRequests,
    listAdminUsers,
    listAdminWallets,
    listPlatformShippingOrders,
    listShippingRates,
    listInspectionRequests,
    listWalletTransactions,
    markAdminNotificationRead,
    markAllAdminNotificationsRead,
    removeAdminListing,
    resolveAdminDispute,
    reviewCompanyVerification,
    reviewListing,
    updateAdminUserStatus,
    updateInspectionReport,
    upsertShippingRate,
};
