import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generateError.js";
import { checkExists } from "../../../utils/checkModelExistence.js";

const createPurchaseRequestService = async ({listingId, requestedQuantity, userId, companyId, roles,})=>{
    // Check user permission
    const allowedRoles = ["BUYER", "ADMIN", "OWNER"];
    const  hasPermission = roles.some((role)=>allowedRoles.includes(role));
    if (!hasPermission) {throw generateError("You are not allowed to create purchase requests",403 );}

    //Validate requested quantity
    const quantity = Number(requestedQuantity);
    if (!Number.isFinite(quantity) ||quantity <= 0) {throw generateError("Requested quantity must be greater than zero",400);}

    // check buyer company
    const company = await checkExists(prisma.company, {
        id: companyId,
    });

    if (!company) {throw generateError("Company not found", 404);}
    if (company.verificationStatus !== "VERIFIED") {
        throw generateError("Your company must be verified to create purchase requests",403);
    }

    const listing = await checkExists(prisma.listing, {id: listingId,});

    if (!listing) {throw generateError("Listing not found", 404);}
    if (listing.status !== "PUBLISHED") {
        throw generateError("This listing is not available for purchase", 400);
    }
    if (listing.companyId === companyId) {
        throw generateError("You cannot purchase from your own company",403);
    }
    // Check active purchase requests
    const activeStatuses = ["PENDING","APPROVED","PRICE_CHANGE_PENDING"];
    const existingRequest = await prisma.purchaseRequest.findFirst({
        where: {
            listingId: listing.id,
            buyerCompanyId: companyId,
            status: {
                in: activeStatuses,
            },
        },
    });
    if (existingRequest) {
      throw generateError("You already have an active purchase request for this listing",409);}


    //Check available quantity
    const availableQuantity = Number(listing.availableQuantity);
    if (availableQuantity <= 0) {
        throw generateError("This listing has no available quantity",400);
    }

    if (quantity > availableQuantity) {
        throw generateError("Requested quantity exceeds available quantity",400);
    }

    if (listing.type === "FIXED") {
        if (quantity !== availableQuantity) {
            throw generateError("You must request the full available quantity for a fixed listing",400);
        }
    }

    if (listing.type === "DYNAMIC") {
        if (listing.minimumOrderQuantity === null) {throw generateError("Minimum order quantity is not configured",400)}
        const minimumQuantity = Number(listing.minimumOrderQuantity);
        if (quantity < minimumQuantity) {throw generateError(`Minimum order quantity is ${minimumQuantity}`,400)}
    }
   

     const purchaseRequest = await prisma.purchaseRequest.create({
        data: {
            requestedQuantity: quantity,
            listingPriceAtRequest: listing.price,
            status: "PENDING",
            listingId: listing.id,
            buyerCompanyId: company.id,
            buyerUserId: userId,
            responseDeadline: null,
        },
    });


    return purchaseRequest;
}


export { createPurchaseRequestService };