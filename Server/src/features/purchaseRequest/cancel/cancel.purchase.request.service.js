import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";
import { notifyCompanyMembers } from "../../notifications/user.notification.service.js";

const cancelPurchaseRequestService = async ({ purchaseRequestId, companyId, db = prisma }) =>
    db.$transaction(async (tx) => {
        const requestBeforeLock = await tx.purchaseRequest.findFirst({
            where: { id: purchaseRequestId, buyerCompanyId: companyId },
            select: { listingId: true },
        });
        if (!requestBeforeLock) {
            throw generateError("Purchase Request not found", 404);
        }

        await tx.$queryRaw`SELECT "id" FROM "Listing" WHERE "id" = ${requestBeforeLock.listingId}::uuid FOR UPDATE`;
        const requestBeforeOrderLock = await tx.purchaseRequest.findUnique({
            where: { id: purchaseRequestId },
            select: { order: { select: { id: true } } },
        });
        if (requestBeforeOrderLock?.order?.id) {
            await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${requestBeforeOrderLock.order.id}::uuid FOR UPDATE`;
        }
        await tx.$queryRaw`SELECT "id" FROM "PurchaseRequest" WHERE "id" = ${purchaseRequestId}::uuid FOR UPDATE`;

        const request = await tx.purchaseRequest.findFirst({
            where: { id: purchaseRequestId, buyerCompanyId: companyId },
            include: { listing: true, order: true },
        });
        if (!request) {
            throw generateError("Purchase Request not found", 404);
        }
        if (request.status === "PAID" || request.order?.status === "ESCROW") {
            throw generateError("Paid requests cannot be cancelled", 400);
        }
        if (!["PENDING", "APPROVED", "PRICE_CHANGE_PENDING"].includes(request.status)) {
            throw generateError("Purchase Request cannot be cancelled", 400);
        }
        if (request.order && request.order.status !== "AWAITING_PAYMENT") {
            throw generateError("Purchase Request cannot be cancelled", 409);
        }

        if (request.inventoryReserved) {
            const released = await tx.listing.updateMany({
                where: {
                    id: request.listingId,
                    reservedQuantity: { gte: request.requestedQuantity },
                },
                data: {
                    availableQuantity: { increment: request.requestedQuantity },
                    reservedQuantity: { decrement: request.requestedQuantity },
                },
            });
            if (released.count !== 1) {
                throw generateError("Reserved inventory is inconsistent", 409);
            }
        }

        if (request.order) {
            await tx.order.update({
                where: { id: request.order.id },
                data: { status: "CANCELLED" },
            });
        }

        const cancelled = await tx.purchaseRequest.update({
            where: { id: request.id },
            data: { status: "CANCELLED", inventoryReserved: false },
        });

        await notifyCompanyMembers(tx, request.listing.companyId, {
            eventKey: `purchase-request-cancelled:${request.id}`,
            type: "PURCHASE_REQUEST_CANCELLED",
            message: "A buyer cancelled a purchase request for your listing.",
            resourceType: "PurchaseRequest",
            resourceId: request.id,
        });

        return cancelled;
    });

export { cancelPurchaseRequestService };
