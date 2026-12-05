import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ACTIVE_AUCTION_STATUSES = [
    "SCHEDULED",
    "ACTIVE",
    "AWAITING_WINNER_PAYMENT",
    "OFFERED_TO_SECOND_BIDDER",
];

const getRoleNames = (roles) => {
    if (!roles) return [];
    const list = Array.isArray(roles) ? roles : [roles];
    return list
        .map((role) => {
            if (typeof role === "string") return role;
            if (typeof role === "object" && role !== null) return role.name ?? role.role ?? null;
            return null;
        })
        .filter(Boolean);
};

const unarchiveListingService = async (listingId, userId, companyId, roles) => {
    if (typeof listingId !== "string" || !UUID_PATTERN.test(listingId)) {
        throw generateError("listingId must be a valid UUID", 400);
    }

    return prisma.$transaction(async (tx) => {
        const listing = await tx.listing.findFirst({
            where: { id: listingId, companyId },
            select: {
                id: true,
                status: true,
                createdById: true,
                auction: { select: { status: true } },
                company: { select: { isPlatformAccount: true } },
                reviews: {
                    where: { status: "PASSED" },
                    select: { id: true },
                    take: 1,
                },
            },
        });

        if (!listing) {
            throw generateError("Listing not found", 404);
        }

        if (listing.company.isPlatformAccount) {
            throw generateError("The platform company cannot manage marketplace listings", 403);
        }

        const roleNames = getRoleNames(roles);
        const isOwnerOrAdmin = roleNames.some((role) => ["OWNER", "ADMIN"].includes(role));
        if (!isOwnerOrAdmin && listing.createdById !== userId) {
            throw generateError("You are not allowed to restore this listing", 403);
        }

        if (listing.status !== "ARCHIVED") {
            throw generateError("Listing is not archived", 409);
        }

        if (listing.auction && ACTIVE_AUCTION_STATUSES.includes(listing.auction.status)) {
            throw generateError("An active auction listing cannot be restored", 409);
        }

        const wasApproved = listing.reviews.length > 0;
        const status = wasApproved ? "PUBLISHED" : "PENDING_MANUAL_REVIEW";

        await tx.listing.update({
            where: { id: listingId },
            data: {
                status,
                publishedAt: wasApproved ? new Date() : null,
            },
        });

        return { listingId, status, wasApproved };
    });
};

export { unarchiveListingService };
