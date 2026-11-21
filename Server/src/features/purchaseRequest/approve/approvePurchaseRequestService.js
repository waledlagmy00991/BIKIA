import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generateError.js";


const approvePurchaseRequestService = async ({
    requestId,
    userId,
    companyId,
    roles,
}) => {
    //check user permission
    const allowedRoles = ["SELLER", "ADMIN", "OWNER"];

    const hasPermission = roles.some((role) =>
        allowedRoles.includes(role)
    );

    if (!hasPermission) {
        throw generateError("You are not allowed to approve purchase requests",403);
    }

    // transection ==> cause sync purchase ==>(if 2 buyer requestPurchese)
    return await prisma.$transaction(async (tx) => {

        //purchase request with listing
        const purchaseRequest = await tx.purchaseRequest.findUnique({
            where: { id: requestId },
            include: { listing: true },
        });

        if (!purchaseRequest) {throw generateError("Purchase request not found", 404)}

        const listing = purchaseRequest.listing;

        if (purchaseRequest.status !== "PENDING") {throw generateError("Only pending purchase requests can be approved",400);}
        if (listing.companyId !== companyId) {throw generateError("You cannot approve requests for another company's listing",403)}
        if (roles.includes("SELLER") &&listing.managerId !== userId) {throw generateError("You are not responsible for this listing",403);}

        
        if (listing.status !== "PUBLISHED") {
            throw generateError("This listing is not available", 400);
        }

        // check if listing price changed
        if (listing.price.toString() !==purchaseRequest.listingPriceAtRequest.toString()) {
            throw generateError( "Listing price changed. Buyer must accept the new price first",409 );}

        //check requested quantity
        const requestedQuantity = purchaseRequest.requestedQuantity;

        if (listing.type === "DYNAMIC") {
            if (listing.minimumOrderQuantity === null ||requestedQuantity.lessThan(listing.minimumOrderQuantity)) {
                throw generateError("Requested quantity is below the minimum order quantity",400);
            }
        }

        // عشان لو فيه بايع عمل طلب وفيه اصلا طلب معمول واتوافق عليه ميتعاملش طلب تاني خلاص
        if (listing.type === "FIXED") {
            if (!listing.availableQuantity.equals(requestedQuantity)) {
                throw generateError("The full available quantity is no longer available", 409);
            }
        }
        

        // Reserve requested quantity
        const reservation = await tx.listing.updateMany({
            where: {
                id: listing.id,
                status: "PUBLISHED",
                availableQuantity:listing.type === "FIXED" ? requestedQuantity: { gte: requestedQuantity }
            },
            data: {
                availableQuantity: {
                    decrement: requestedQuantity,
                },
                reservedQuantity: {
                    increment: requestedQuantity,
                },
            },
        });

        if (reservation.count !== 1) {
            throw generateError("Requested quantity is no longer available",409);
        }
         //updata PurchaseRequest 
        const updatedRequest = await tx.purchaseRequest.update({
            where: { id: requestId },
            data: {
                status: "APPROVED",
                agreedUnitPrice: listing.price,
                listingSnapshot: {
                    price: listing.price.toString(),
                    condition: listing.condition,
                    defects: listing.defects,
                    specifications: listing.specifications,
                },
                respondedAt: new Date(),
                responseDeadline: new Date(Date.now() + 48 * 60 * 60 * 1000),
            },

           
        });
        return updatedRequest;
        });
    
};


export { approvePurchaseRequestService };
