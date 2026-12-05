import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";
import { notifyUser } from "../../notifications/user.notification.service.js";

const rejectPurchaseRequestService = async ({
    requestId,
    userId,
    companyId,
    roles,
    reason,
    db = prisma,
    now = new Date(),
}) => db.$transaction(async (tx) => {
    const requestBeforeLock = await tx.purchaseRequest.findUnique({
        where: { id: requestId },
        select: { listingId: true },
    });
    if (!requestBeforeLock) {
        throw generateError("Purchase request not found", 404);
    }

    await tx.$queryRaw`SELECT "id" FROM "Listing" WHERE "id" = ${requestBeforeLock.listingId}::uuid FOR UPDATE`;
    await tx.$queryRaw`SELECT "id" FROM "PurchaseRequest" WHERE "id" = ${requestId}::uuid FOR UPDATE`;

    const request = await tx.purchaseRequest.findUnique({
        where: { id: requestId },
        include: { listing: true },
    });
    if (!request) {
        throw generateError("Purchase request not found", 404);
    }
    if (request.status !== "PENDING") {
        throw generateError("Only pending purchase requests can be rejected", 400);
    }
    if (request.listing.companyId !== companyId) {
        throw generateError("You cannot reject requests for another company's listing", 403);
    }
    const isOwnerOrAdmin = roles.some((role) => ["OWNER", "ADMIN"].includes(role));
    if (!isOwnerOrAdmin && roles.includes("SELLER") && request.listing.managerId !== userId) {
        throw generateError("You are not responsible for this listing", 403);
    }

    const rejected = await tx.purchaseRequest.update({
        where: { id: request.id },
        data: {
            status: "REJECTED",
            respondedAt: now,
            respondedById: userId,
            responseReason: reason || null,
        },
    });

    await notifyUser(tx, request.buyerUserId, {
        eventKey: `purchase-request-rejected:${request.id}`,
        type: "PURCHASE_REQUEST_REJECTED",
        message: "Your purchase request was rejected by the seller.",
        resourceType: "PurchaseRequest",
        resourceId: request.id,
        payload: { reason },
    });

    return rejected;
});

export { rejectPurchaseRequestService };
