import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";
import { normalizeQuantity } from "../../auction/money.js";
import { notifyCompanyMembers } from "../../notifications/user.notification.service.js";
import { detectBlockedContent } from "../../chat/chat.moderation.js";

const NOTE_MAX_LENGTH = 500;

const createPurchaseRequestService = async ({
    listingId,
    requestedQuantity,
    noteToSeller,
    userId,
    companyId,
    db = prisma,
}) => db.$transaction(async (tx) => {
    const quantity = normalizeQuantity(requestedQuantity);
    const buyerNote = typeof noteToSeller === "string" ? noteToSeller.trim().slice(0, NOTE_MAX_LENGTH) : "";
    if (buyerNote && detectBlockedContent(buyerNote)) {
        const error = generateError(
            "Notes cannot contain emails, phone numbers, links or any contact outside Bikia",
            422
        );
        error.code = "NOTE_BLOCKED";
        throw error;
    }

    await tx.$queryRaw`SELECT "id" FROM "Listing" WHERE "id" = ${listingId}::uuid FOR UPDATE`;

    const company = await tx.company.findUnique({ where: { id: companyId } });
    if (!company) {
        throw generateError("Company not found", 404);
    }
    if (company.isPlatformAccount) {
        throw generateError("The platform company cannot create purchase requests", 403);
    }
    if (company.verificationStatus !== "VERIFIED") {
        throw generateError("Your company must be verified to create purchase requests", 403);
    }

    const listing = await tx.listing.findUnique({
        where: { id: listingId },
        include: { company: { select: { isPlatformAccount: true } } },
    });

    if (!listing) {
        throw generateError("Listing not found", 404);
    }
    if (listing.company.isPlatformAccount) {
        throw generateError("The platform company cannot sell marketplace listings", 409);
    }
    if (listing.salesMethod !== "FIXED_PRICE") {
        throw generateError("Auction listings cannot use purchase requests", 409);
    }
    if (listing.status !== "PUBLISHED") {
        throw generateError("This listing is not available for purchase", 400);
    }
    if (listing.companyId === companyId) {
        throw generateError("You cannot purchase from your own company", 403);
    }

    const activeRequest = await tx.purchaseRequest.findFirst({
        where: {
            listingId: listing.id,
            buyerCompanyId: companyId,
            status: { in: ["PENDING", "APPROVED", "PRICE_CHANGE_PENDING"] },
        },
    });
    if (activeRequest) {
        throw generateError("You already have an active purchase request for this listing", 409);
    }

    const availableQuantity = listing.availableQuantity;
    if (availableQuantity.lessThanOrEqualTo(0)) {
        throw generateError("This listing has no available quantity", 400);
    }
    if (quantity.greaterThan(availableQuantity)) {
        throw generateError("Requested quantity exceeds available quantity", 400);
    }
    if (listing.type === "FIXED" && !quantity.equals(availableQuantity)) {
        throw generateError("You must request the full available quantity for a fixed listing", 400);
    }
    if (
        listing.type === "DYNAMIC" &&
        (!listing.minimumOrderQuantity || quantity.lessThan(listing.minimumOrderQuantity))
    ) {
        throw generateError(
            `Minimum order quantity is ${listing.minimumOrderQuantity?.toString() ?? "not configured"}`,
            400
        );
    }

    const purchaseRequest = await tx.purchaseRequest.create({
        data: {
            requestedQuantity: quantity,
            listingPriceAtRequest: listing.price,
            status: "PENDING",
            listingId: listing.id,
            buyerCompanyId: company.id,
            buyerUserId: userId,
            buyerNote: buyerNote || null,
        },
    });

    await notifyCompanyMembers(tx, listing.companyId, {
        eventKey: `purchase-request-created:${purchaseRequest.id}`,
        type: "PURCHASE_REQUEST_CREATED",
        message: "A buyer submitted a purchase request for your listing.",
        resourceType: "PurchaseRequest",
        resourceId: purchaseRequest.id,
        payload: { listingId: listing.id },
    });

    return purchaseRequest;
});

export { createPurchaseRequestService };
