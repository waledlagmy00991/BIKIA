import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";
import { calculateOrderTotal, toDecimal } from "../../auction/money.js";
import { computeShippingAmount } from "../../shipping/shipping.service.js";
import { notifyUser } from "../../notifications/user.notification.service.js";
import { newTrackingToken } from "../../shipping/shipping.fee.service.js";

const PAYMENT_WINDOW_MS = 72 * 60 * 60 * 1000;

const lockListing = (tx, listingId) =>
    tx.$queryRaw`SELECT "id" FROM "Listing" WHERE "id" = ${listingId}::uuid FOR UPDATE`;

const approvePurchaseRequestService = async ({
    requestId,
    userId,
    companyId,
    roles,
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

    await lockListing(tx, requestBeforeLock.listingId);
    await tx.$queryRaw`SELECT "id" FROM "PurchaseRequest" WHERE "id" = ${requestId}::uuid FOR UPDATE`;

    const purchaseRequest = await tx.purchaseRequest.findUnique({
        where: { id: requestId },
        include: { listing: true },
    });
    if (!purchaseRequest) {
        throw generateError("Purchase request not found", 404);
    }

    const listing = purchaseRequest.listing;
    if (purchaseRequest.status !== "PENDING") {
        throw generateError("Only pending purchase requests can be approved", 400);
    }
    if (listing.companyId !== companyId) {
        throw generateError("You cannot approve requests for another company's listing", 403);
    }
    const isOwnerOrAdmin = roles.some((role) => ["OWNER", "ADMIN"].includes(role));
    if (!isOwnerOrAdmin && roles.includes("SELLER") && listing.managerId !== userId) {
        throw generateError("You are not responsible for this listing", 403);
    }
    if (listing.salesMethod !== "FIXED_PRICE" || listing.status !== "PUBLISHED") {
        throw generateError("This listing is not available for purchase", 400);
    }
    if (!listing.price.equals(purchaseRequest.listingPriceAtRequest)) {
        throw generateError("Listing price changed. Buyer must accept the new price first", 409);
    }

    const requestedQuantity = purchaseRequest.requestedQuantity;
    if (listing.type === "DYNAMIC" && (
        listing.minimumOrderQuantity === null ||
        requestedQuantity.lessThan(listing.minimumOrderQuantity)
    )) {
        throw generateError("Requested quantity is below the minimum order quantity", 400);
    }
    if (requestedQuantity.greaterThan(listing.availableQuantity)) {
        throw generateError("Requested quantity is no longer available", 409);
    }
    if (listing.type === "FIXED") {
        const otherApprovedRequest = await tx.purchaseRequest.findFirst({
            where: {
                listingId: listing.id,
                status: "APPROVED",
                id: { not: purchaseRequest.id },
            },
            select: { id: true },
        });
        if (otherApprovedRequest || !listing.availableQuantity.equals(requestedQuantity)) {
            throw generateError("The full available quantity is no longer available", 409);
        }
    }

    const unitPrice = listing.price;
    const buyerCompany = await tx.company.findUnique({
        where: { id: purchaseRequest.buyerCompanyId },
        select: { city: true },
    });
    const shipping = listing.shippingResponsibility === "PLATFORM"
        ? computeShippingAmount({
            quantity: requestedQuantity,
            unit: listing.unit,
            destination: buyerCompany?.city,
        })
        : null;
    const amount = calculateOrderTotal(requestedQuantity, unitPrice).plus(shipping?.amount ?? 0);
    if (amount.lessThanOrEqualTo(0)) {
        throw generateError("Purchase total is below the minimum payable BAME amount", 400);
    }
    if (amount.greaterThan("9999999999999999.99")) {
        throw generateError("Purchase total exceeds the supported BAME amount", 400);
    }
    const paymentDeadline = new Date(now.getTime() + PAYMENT_WINDOW_MS);
    const snapshot = {
        title: listing.title,
        description: listing.description,
        type: listing.type,
        unit: listing.unit,
        price: unitPrice.toString(),
        condition: listing.condition,
        storageRequirements: listing.storageRequirements,
        defects: listing.defects,
        specifications: listing.specifications,
        shippingResponsibility: listing.shippingResponsibility,
        ...(shipping && {
            shippingAmount: shipping.amount.toString(),
            shippingBundles: shipping.bundles,
            shippingWeightKg: shipping.weightKg.toString(),
            shippingFee: shipping.amount.toString(),
        }),
    };

    const updatedRequest = await tx.purchaseRequest.update({
        where: { id: purchaseRequest.id },
        data: {
            status: "APPROVED",
            agreedUnitPrice: unitPrice,
            listingSnapshot: snapshot,
            paymentDeadline,
            inventoryReserved: false,
            respondedAt: now,
            respondedById: userId,
        },
    });

    const order = await tx.order.create({
        data: {
            purchaseRequestId: purchaseRequest.id,
            listingId: listing.id,
            buyerCompanyId: purchaseRequest.buyerCompanyId,
            sellerCompanyId: listing.companyId,
            buyerUserId: purchaseRequest.buyerUserId,
            amount,
            escrowAmount: 0,
            shippingAmount: shipping?.amount ?? toDecimal(0),
            shippingBundles: shipping?.bundles ?? null,
            shippingBundlePrice: shipping?.bundlePrice ?? null,
            shippingFee: shipping?.amount ?? toDecimal(0),
            trackingToken: newTrackingToken(),
            quantity: requestedQuantity,
            unitPrice,
            productSnapshot: snapshot,
            status: "AWAITING_PAYMENT",
        },
    });

    await notifyUser(tx, purchaseRequest.buyerUserId, {
        eventKey: `purchase-request-approved:${purchaseRequest.id}`,
        type: "PURCHASE_REQUEST_APPROVED",
        message: "Your purchase request was approved. Pay within 72 hours to confirm the order.",
        resourceType: "Order",
        resourceId: order.id,
        payload: { purchaseRequestId: purchaseRequest.id, paymentDeadline: paymentDeadline.toISOString() },
    });

    return { ...updatedRequest, order };
});

export { approvePurchaseRequestService };
