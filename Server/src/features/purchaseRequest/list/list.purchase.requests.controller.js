import asyncWrapper from "../../../middlewares/async.wrapper.js";
import { prisma } from "../../../config/db.js";

const serializePurchaseRequest = (req) => ({
    id: req.id,
    listingId: req.listingId,
    listingTitle: req.listing?.title ?? req.listingSnapshot?.title ?? "",
    unit: req.listing?.unit ?? req.listingSnapshot?.unit ?? "",
    sellerId: req.listing?.companyId ?? "",
    sellerName: req.listing?.company?.name ?? "",
    buyerId: req.buyerCompanyId ?? "",
    buyerUserId: req.buyerUserId ?? "",
    buyerName: req.buyerCompany?.name ?? req.buyerUser?.name ?? req.buyerUser?.email ?? "",
    quantity: Number(req.requestedQuantity ?? 0),
    acceptedQuantity: Number(req.requestedQuantity ?? 0),
    unitPrice: Number(req.listingPriceAtRequest ?? 0),
    acceptedUnitPrice: req.agreedUnitPrice != null ? Number(req.agreedUnitPrice) : Number(req.listingPriceAtRequest ?? 0),
    total: req.order ? Number(req.order.amount ?? 0) : null,
    status: String(req.status ?? "PENDING").toLowerCase(),
    createdAt: req.createdAt,
    respondedAt: req.respondedAt ?? null,
    responseDeadline: req.responseDeadline ?? null,
    paymentDeadline: req.paymentDeadline ?? null,
    paidAt: req.order?.paidAt ?? null,
    orderStatus: req.order?.status ?? null,
    orderId: req.order?.id ?? null,
    shippingStatus: req.order?.shippingStatus ?? null,
    shippingAmount: req.order?.shippingAmount != null ? Number(req.order.shippingAmount) : 0,
    deliveryAddress: req.order?.deliveryAddress ?? null,
    escrowReleaseAt: req.order?.escrowReleaseAt ?? null,
    shippingResponsibility: req.listing?.shippingResponsibility ?? null,
    shippingCarrier: req.order?.shippingCarrier ?? null,
    trackingNumber: req.order?.trackingNumber ?? null,
    trackingUrl: req.order?.trackingUrl ?? null,
    shippedAt: req.order?.shippedAt ?? null,
    deliveredAt: req.order?.deliveredAt ?? null,
    noteToSeller: req.buyerNote ?? null,
    image: req.listing?.media?.[0]?.url ?? null,
});

const listPurchaseRequestsController = asyncWrapper(async (req, res) => {
    const { userId, companyId, roles = [] } = req.userData;
    const isOwnerOrAdmin = roles.some((role) => ["OWNER", "ADMIN"].includes(role));
    const personal = req.query.scope === "personal";
    const canSell = isOwnerOrAdmin || roles.includes("SELLER");
    const canBuy = isOwnerOrAdmin || roles.includes("BUYER");

    const include = {
        listing: {
            select: {
                id: true,
                title: true,
                unit: true,
                companyId: true,
                shippingResponsibility: true,
                company: { select: { name: true } },
                media: {
                    where: { type: "IMAGE" },
                    orderBy: { displayOrder: "asc" },
                    take: 1,
                    select: { url: true },
                },
            },
        },
        buyerCompany: { select: { name: true } },
        buyerUser: { select: { id: true, name: true, email: true } },
        order: {
            select: {
                id: true,
                status: true,
                amount: true,
                paidAt: true,
                shippingStatus: true,
                shippingAmount: true,
                deliveryAddress: true,
                escrowReleaseAt: true,
                shippingCarrier: true,
                trackingNumber: true,
                trackingUrl: true,
                shippedAt: true,
                deliveredAt: true,
            },
        },
    };

    const [buyerRows, sellerRows] = await Promise.all([
        canBuy && companyId
            ? prisma.purchaseRequest.findMany({
                where: personal
                    ? { buyerUserId: userId }
                    : { buyerCompanyId: companyId },
                include,
                orderBy: { createdAt: "desc" },
                take: 50,
            })
            : [],
        canSell && companyId
            ? prisma.purchaseRequest.findMany({
                where: {
                    listing: {
                        companyId,
                        ...(personal || (!isOwnerOrAdmin && roles.includes("SELLER"))
                            ? { OR: [{ managerId: userId }, { createdById: userId }] }
                            : {}),
                    },
                },
                include,
                orderBy: { createdAt: "desc" },
                take: 50,
            })
            : [],
    ]);

    return res.status(200).json({
        success: true,
        message: "Purchase requests retrieved successfully",
        data: {
            buyer: buyerRows.map(serializePurchaseRequest),
            seller: sellerRows.map(serializePurchaseRequest),
        },
    });
});

export { listPurchaseRequestsController };
