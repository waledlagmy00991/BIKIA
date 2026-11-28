import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";

const cancelPurchaseRequestService = async ({purchaseRequestId,companyId}) => {
    return await prisma.$transaction(async (tx) => {

        //find Request
        const purchaseRequest = await tx.purchaseRequest.findFirst({
            where: {
                id: purchaseRequestId,
                buyerCompanyId: companyId,
            },
            include: {
                listing: true,
            },
        });

        if (!purchaseRequest) {
            throw generateError("Purchase Request not found", 404);
        }

        //check current status
        if (purchaseRequest.status === "PAID") {
            throw generateError("Paid requests cannot be cancelled",400);
        }

        if (purchaseRequest.status !== "PENDING" &&purchaseRequest.status !== "APPROVED") {
            throw generateError("Purchase Request cannot be cancelled",400);
        }

        //cancel the Purchase Request
        const cancellation = await tx.purchaseRequest.updateMany({
            where: {
                id: purchaseRequestId,
                buyerCompanyId: companyId,
                status: purchaseRequest.status,
            },
            data: {
                status: "CANCELLED",
            },
        });

        if (cancellation.count !== 1) {
            throw generateError("Purchase Request status has changed",409);
        }

        //release reserved quantity if request was APPROVED
        if (purchaseRequest.status === "APPROVED") {
            const releaseReservation = await tx.listing.updateMany({
                where: {
                    id: purchaseRequest.listingId,
                },
                data: {
                    availableQuantity: {
                        increment: purchaseRequest.requestedQuantity,
                    },
                    reservedQuantity: {
                        decrement: purchaseRequest.requestedQuantity,
                    },
                },
            });

            if (releaseReservation.count !== 1) {
                throw generateError("Failed to release reserved quantity", 409);
            }
        }

  
        return await tx.purchaseRequest.findUnique({
            where: {
                id: purchaseRequestId,
            },
        });
    });
};

export { cancelPurchaseRequestService };
