import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";
import { notifyListingStakeholders } from "../../notifications/user.notification.service.js";

const deleteListingService = async (
    listingId,
    userId,
    companyId,
    roles
) => {
    const result = await prisma.$transaction(async (tx) => {

        // 1. Check if listing exists and belongs to the user's company
        const listing = await tx.listing.findFirst({
            where: {
                id: listingId,
                companyId,
            },
            select: {
                id: true,
                status: true,
                createdById: true,
                company: { select: { isPlatformAccount: true } },
                auction: { select: { status: true } },
            },
        });

        if (!listing) {
            throw generateError("Listing not found", 404);
        }

        if (listing.company.isPlatformAccount) {
            throw generateError("The platform company cannot archive marketplace listings", 403);
        }

        if (
            listing.auction &&
            ["SCHEDULED", "ACTIVE", "AWAITING_WINNER_PAYMENT", "OFFERED_TO_SECOND_BIDDER"]
                .includes(listing.auction.status)
        ) {
            throw generateError("An active auction listing cannot be archived", 409);
        }

        // 2. Check permissions
        const isAdminOrOwner = roles.some((role) =>
            ["ADMIN", "OWNER"].includes(role)
        );

        const isListingCreator = listing.createdById === userId;

        if (!isAdminOrOwner && !isListingCreator) {
            throw generateError(
                "You are not allowed to archive this listing",
                403
            );
        }

        // 3. Check if listing is already archived
        if (listing.status === "ARCHIVED") {
            throw generateError(
                "Listing is already archived",
                409
            );
        }

        // 4. Check for approved or paid purchase requests
        const blockingRequest = await tx.purchaseRequest.findFirst({
            where: {
                listingId,
                status: {
                    in: ["APPROVED", "PAID"],
                },
            },
            select: {
                id: true,
                status: true,
            },
        });

        if (blockingRequest) {
            throw generateError(
                "Cannot archive listing because it has approved or paid purchase requests",
                409
            );
        }

        // 5. Soft delete: change status to ARCHIVED
        await tx.listing.update({
            where: {
                id: listingId,
            },
            data: {
                status: "ARCHIVED",
            },
        });
        await notifyListingStakeholders(tx, {
            listingId,
            companyId,
            eventKey: `listing-archived:${listingId}`,
            type: "LISTING_DELETED",
            message: "Your listing was archived.",
            resourceType: "Listing",
            resourceId: listingId,
        });

        return {
            message: "Listing archived successfully",
            listingId,
            status: "ARCHIVED",
        };
    });

    return result;
};

export default deleteListingService;