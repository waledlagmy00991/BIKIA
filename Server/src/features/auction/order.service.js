import { prisma } from "../../config/db.js";
import generateError from "../../utils/generate.error.js";
import { notifySiteAdmins, writeAdminAudit } from "../admin/admin.audit.service.js";
import { getPlatformWallet } from "./platform.company.service.js";
import { settleEscrowToSeller } from "./escrow.settlement.service.js";
import {
    changeLockedBalance,
    creditAvailableWallet,
} from "./wallet.ledger.service.js";
import { sameMoney } from "./money.js";
import { notifyCompanyMembers, notifyUser } from "../notifications/user.notification.service.js";
import { purgeConversationForOrder } from "../chat/chat.service.js";
import { emitChatActivity } from "../../socket/io.registry.js";

const ORDER_MEMBER_ROLES = new Set(["BUYER", "SELLER", "ADMIN", "OWNER"]);
const ESCROW_PERIOD_MS = 14 * 24 * 60 * 60 * 1000;

const lockOrder = async (tx, orderId) => {
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderId}::uuid FOR UPDATE`;
};

const requireOrderMember = async (tx, { userId, companyId }) => {
    const user = await tx.user.findUnique({
        where: { id: userId },
        include: {
            roles: { select: { name: true } },
            company: { select: { id: true, isPlatformAccount: true } },
        },
    });

    if (
        !user ||
        user.status !== "ACTIVE" ||
        user.companyId !== companyId ||
        user.company?.id !== companyId ||
        user.company.isPlatformAccount ||
        !user.roles.some((role) => ORDER_MEMBER_ROLES.has(role.name))
    ) {
        throw generateError("An active member of this company is required", 403);
    }

    return user;
};

const getCompanyOrders = async ({ userId, companyId, roles = [], status, page = 1, limit = 20, personal = false, db = prisma }) => {
    const user = await db.user.findUnique({
        where: { id: userId },
        select: {
            status: true,
            companyId: true,
            roles: { select: { name: true } },
            company: { select: { isPlatformAccount: true } },
        },
    });

    if (
        !user ||
        user.status !== "ACTIVE" ||
        user.companyId !== companyId ||
        user.company?.isPlatformAccount ||
        !user.roles.some((role) => ORDER_MEMBER_ROLES.has(role.name))
    ) {
        throw generateError("An active member of this company is required", 403);
    }

    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const canSeeBuyerOrders = roles.some((role) => ["BUYER", "OWNER", "ADMIN"].includes(role));
    const canSeeSellerOrders = roles.some((role) => ["SELLER", "OWNER", "ADMIN"].includes(role));
    const personalOrderScopes = [
        ...(canSeeBuyerOrders ? [{ buyerUserId: userId }] : []),
        ...(canSeeSellerOrders
            ? [{
                sellerCompanyId: companyId,
                listing: { OR: [{ createdById: userId }, { managerId: userId }] },
            }]
            : []),
    ];
    const where = {
        OR: personal
            ? (personalOrderScopes.length ? personalOrderScopes : [{ id: "00000000-0000-0000-0000-000000000000" }])
            : [{ buyerCompanyId: companyId }, { sellerCompanyId: companyId }],
        ...(status && { status }),
    };

    const [items, total] = await Promise.all([
        db.order.findMany({
            where,
            include: {
                listing: {
                    select: {
                        id: true,
                        title: true,
                        unit: true,
                        shippingResponsibility: true,
                        governorate: true,
                        city: true,
                        createdById: true,
                        managerId: true,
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
                sellerCompany: { select: { name: true } },
                dispute: true,
            },
            orderBy: { createdAt: "desc" },
            skip: (safePage - 1) * safeLimit,
            take: safeLimit,
        }),
        db.order.count({ where }),
    ]);

    return { items, page: safePage, limit: safeLimit, total };
};

const getCompanyOrder = async ({ orderId, userId, companyId, db = prisma }) => {
    await requireOrderMember(db, { userId, companyId });
    const order = await db.order.findFirst({
        where: {
            id: orderId,
            OR: [{ buyerCompanyId: companyId }, { sellerCompanyId: companyId }],
        },
        include: {
            listing: {
                select: {
                    id: true,
                    title: true,
                    unit: true,
                    totalQuantity: true,
                    shippingResponsibility: true,
                    governorate: true,
                    city: true,
                },
            },
            dispute: true,
            auction: { select: { id: true, status: true, endsAt: true } },
            purchaseRequest: { select: { id: true, status: true, paymentDeadline: true } },
        },
    });

    if (!order) {
        throw generateError("Order not found", 404);
    }

    return order;
};

const openOrderDispute = async ({
    orderId,
    userId,
    companyId,
    reason,
    db = prisma,
    now = new Date(),
}) => db.$transaction(async (tx) => {
    await lockOrder(tx, orderId);
    const user = await requireOrderMember(tx, { userId, companyId });
    const order = await tx.order.findUnique({ where: { id: orderId } });

    if (!order || ![order.buyerCompanyId, order.sellerCompanyId].includes(companyId)) {
        throw generateError("Order not found", 404);
    }

    if (order.status !== "ESCROW" || order.escrowAmount.lessThanOrEqualTo(0)) {
        throw generateError("This order is no longer eligible for a dispute", 409);
    }

    const dispute = await tx.orderDispute.create({
        data: {
            orderId,
            openedById: user.id,
            openedByCompanyId: companyId,
            reason,
            status: "OPEN",
        },
    });

    await tx.order.update({
        where: { id: orderId },
        data: { status: "DISPUTED" },
    });

    await notifySiteAdmins(tx, {
        eventKey: `order-dispute-opened:${dispute.id}`,
        type: "ORDER_DISPUTE_OPENED",
        message: "A company opened a dispute on an order.",
        resourceType: "OrderDispute",
        resourceId: dispute.id,
        payload: { orderId },
    });
    await notifyUser(tx, order.buyerUserId, {
        eventKey: `order-dispute-opened:${dispute.id}`,
        type: "ORDER_DISPUTE_OPENED",
        message: "A dispute was opened for your order.",
        resourceType: "OrderDispute",
        resourceId: dispute.id,
    });
    await notifyCompanyMembers(tx, order.sellerCompanyId, {
        eventKey: `order-dispute-opened:${dispute.id}`,
        type: "ORDER_DISPUTE_OPENED",
        message: "A dispute was opened for an order involving your company.",
        resourceType: "OrderDispute",
        resourceId: dispute.id,
    });

    return dispute;
});

const resolveOrderDispute = async (tx, {
    disputeId,
    actorId,
    resolution,
    resolutionReason,
    now = new Date(),
}) => {
    const disputeBeforeLock = await tx.orderDispute.findUnique({
        where: { id: disputeId },
        select: { orderId: true },
    });
    if (!disputeBeforeLock) {
        throw generateError("Dispute not found", 404);
    }

    await lockOrder(tx, disputeBeforeLock.orderId);
    const dispute = await tx.orderDispute.findUnique({
        where: { id: disputeId },
        include: { order: true },
    });

    if (!dispute) {
        throw generateError("Dispute not found", 404);
    }
    if (dispute.status !== "OPEN" || dispute.order.status !== "DISPUTED") {
        throw generateError("Dispute has already been resolved", 409);
    }
    if (!["SELLER_RELEASE", "BUYER_REFUND"].includes(resolution)) {
        throw generateError("A valid dispute resolution is required", 400);
    }
    if (!sameMoney(dispute.order.amount, dispute.order.escrowAmount)) {
        throw generateError("Order total and locked escrow amount do not match", 409);
    }

    const { wallet: platformWallet } = await getPlatformWallet(tx);
    const refundBuyer = resolution === "BUYER_REFUND";

    if (refundBuyer) {
        await changeLockedBalance(tx, {
            walletId: platformWallet.id,
            amount: dispute.order.amount,
            direction: "DECREASE",
            type: "ESCROW_REFUND",
            idempotencyKey: `order:${dispute.orderId}:dispute-release`,
            description: "Release disputed escrow for buyer refund",
            actorUserId: actorId,
            orderId: dispute.orderId,
        });

        await creditAvailableWallet(tx, {
            companyId: dispute.order.buyerCompanyId,
            amount: dispute.order.amount,
            type: "ESCROW_REFUND",
            idempotencyKey: `order:${dispute.orderId}:dispute-recipient-credit`,
            description: "Order escrow refunded to buyer after dispute resolution",
            actorUserId: actorId,
            orderId: dispute.orderId,
            createIfMissing: true,
        });
    } else {
        await settleEscrowToSeller(tx, {
            order: dispute.order,
            actorUserId: actorId,
            keyPrefix: `order:${dispute.orderId}:dispute`,
        });
    }

    const resolved = await tx.orderDispute.update({
        where: { id: disputeId },
        data: {
            status: "RESOLVED",
            resolution,
            resolutionReason,
            resolvedById: actorId,
            resolvedAt: now,
        },
    });

    await tx.order.update({
        where: { id: dispute.orderId },
        data: {
            status: refundBuyer ? "REFUNDED" : "COMPLETED",
            escrowAmount: 0,
            ...(refundBuyer ? { refundedAt: now } : { completedAt: now }),
        },
    });

    await purgeConversationForOrder(tx, dispute.orderId);

    await writeAdminAudit(tx, {
        actorId,
        action: "ORDER_DISPUTE_RESOLVED",
        resourceType: "OrderDispute",
        resourceId: disputeId,
        reason: resolutionReason,
        details: {
            orderId: dispute.orderId,
            resolution,
            amount: dispute.order.amount.toString(),
        },
    });

    await notifyUser(tx, dispute.order.buyerUserId, {
        eventKey: `order-dispute-resolved:${dispute.id}`,
        type: "ORDER_DISPUTE_RESOLVED",
        message: "The dispute for your order has been resolved.",
        resourceType: "OrderDispute",
        resourceId: dispute.id,
        payload: { resolution },
    });
    await notifyCompanyMembers(tx, dispute.order.sellerCompanyId, {
        eventKey: `order-dispute-resolved:${dispute.id}`,
        type: "ORDER_DISPUTE_RESOLVED",
        message: "A dispute involving your company has been resolved.",
        resourceType: "OrderDispute",
        resourceId: dispute.id,
        payload: { resolution },
    });

    return resolved;
};

const updateOrderShipping = async ({
    orderId,
    userId,
    companyId,
    shippingStatus,
    carrier,
    trackingNumber,
    trackingUrl,
    db = prisma,
    now = new Date(),
}) => db.$transaction(async (tx) => {
    await lockOrder(tx, orderId);
    const order = await tx.order.findUnique({
        where: { id: orderId },
        include: {
            listing: {
                select: {
                    shippingResponsibility: true,
                    createdById: true,
                    managerId: true,
                },
            },
        },
    });

    if (!order) {
        throw generateError("Order not found", 404);
    }

    const platformShips = order.listing?.shippingResponsibility === "PLATFORM";
    let user;

    if (platformShips) {
        user = await tx.user.findUnique({
            where: { id: userId },
            include: { roles: { select: { name: true } } },
        });
        if (!user || user.status !== "ACTIVE" || !user.roles.some(({ name }) => name === "SITE_ADMIN")) {
            throw generateError("Only site administrators can update platform shipping", 403);
        }
    } else {
        user = await requireOrderMember(tx, { userId, companyId });
        if (order.sellerCompanyId !== companyId) {
            throw generateError("Order not found", 404);
        }
        if (!user.roles.some(({ name }) => ["SELLER", "ADMIN", "OWNER"].includes(name))) {
            throw generateError("Seller company permissions are required", 403);
        }
    }

    if (order.status !== "ESCROW" || order.shippingStatus === "DELIVERED") {
        throw generateError("This order cannot be updated for shipping", 409);
    }
    const buyerCollects = order.listing?.shippingResponsibility === "BUYER";
    if (
        (shippingStatus === "PROCESSING" && !["NOT_STARTED", "PROCESSING"].includes(order.shippingStatus)) ||
        (shippingStatus === "SHIPPED" &&
            !["PROCESSING", "SHIPPED"].includes(order.shippingStatus) &&
            !(order.shippingStatus === "NOT_STARTED" && buyerCollects))
    ) {
        throw generateError("Invalid shipping status transition", 409);
    }
    if (order.shippingStatus === "SHIPPED" && shippingStatus !== "SHIPPED") {
        throw generateError("Shipping status cannot move backwards", 409);
    }

    const updated = await tx.order.update({
        where: { id: order.id },
        data: {
            shippingStatus,
            ...(carrier !== undefined && { shippingCarrier: carrier || null }),
            ...(trackingNumber !== undefined && { trackingNumber: trackingNumber || null }),
            ...(trackingUrl !== undefined && { trackingUrl: trackingUrl || null }),
            ...(shippingStatus === "SHIPPED" && !order.shippedAt && {
                shippedAt: now,
                escrowReleaseAt: new Date(now.getTime() + ESCROW_PERIOD_MS),
            }),
        },
    });

    if (shippingStatus !== order.shippingStatus) {
        await notifyUser(tx, order.buyerUserId, {
            eventKey: `order-shipping:${order.id}:${shippingStatus}`,
            type: "ORDER_SHIPPING_UPDATED",
            message: shippingStatus === "SHIPPED"
                ? "Your order has been shipped."
                : "The seller is preparing your order for shipment.",
            resourceType: "Order",
            resourceId: order.id,
            payload: { shippingStatus },
        });
    }

    if (shippingStatus === "SHIPPED" && order.shippingStatus !== "SHIPPED") {
        emitChatActivity(
            [order.buyerUserId, order.listing?.createdById, order.listing?.managerId],
            order.id,
        );
    }

    return updated;
});

const confirmOrderDelivery = async ({
    orderId,
    userId,
    companyId,
    db = prisma,
    now = new Date(),
}) => db.$transaction(async (tx) => {
    await lockOrder(tx, orderId);
    const user = await requireOrderMember(tx, { userId, companyId });
    const order = await tx.order.findUnique({ where: { id: orderId } });

    if (!order || order.buyerCompanyId !== companyId) {
        throw generateError("Order not found", 404);
    }
    if (!user.roles.some(({ name }) => ["BUYER", "ADMIN", "OWNER"].includes(name))) {
        throw generateError("Buyer company permissions are required", 403);
    }
    if (order.status !== "ESCROW" || order.shippingStatus !== "SHIPPED") {
        throw generateError("Only shipped orders can be confirmed as delivered", 409);
    }

    const settlement = order.escrowAmount.greaterThan(0)
        ? await settleEscrowToSeller(tx, { order, actorUserId: user.id })
        : null;

    const updated = await tx.order.update({
        where: { id: order.id },
        data: {
            shippingStatus: "DELIVERED",
            deliveredAt: now,
            ...(settlement && { status: "COMPLETED", escrowAmount: 0, completedAt: now }),
        },
    });

    await purgeConversationForOrder(tx, order.id);

    await notifyCompanyMembers(tx, order.sellerCompanyId, {
        eventKey: `order-delivered:${order.id}`,
        type: "ORDER_DELIVERY_CONFIRMED",
        message: "The buyer confirmed delivery of the order.",
        resourceType: "Order",
        resourceId: order.id,
    });

    if (settlement) {
        await notifySiteAdmins(tx, {
            eventKey: `order-escrow-released:${order.id}`,
            type: "ESCROW_RELEASED",
            message: "An order escrow was released to the seller.",
            resourceType: "Order",
            resourceId: order.id,
        });
        await notifyUser(tx, order.buyerUserId, {
            eventKey: `order-completed:${order.id}`,
            type: "ORDER_COMPLETED",
            message: "You confirmed delivery and your order was completed.",
            resourceType: "Order",
            resourceId: order.id,
        });
        await notifyCompanyMembers(tx, order.sellerCompanyId, {
            eventKey: `order-escrow-released:${order.id}`,
            type: "ORDER_COMPLETED",
            message: "The buyer confirmed delivery and the order funds were released to your wallet.",
            resourceType: "Order",
            resourceId: order.id,
            payload: { amount: settlement.sellerAmount.toString() },
        });
    }

    return updated;
});

export {
    confirmOrderDelivery,
    getCompanyOrder,
    getCompanyOrders,
    openOrderDispute,
    resolveOrderDispute,
    updateOrderShipping,
};
