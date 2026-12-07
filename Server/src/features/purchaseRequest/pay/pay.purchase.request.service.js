import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";
import { getPlatformWallet } from "../../auction/platform.company.service.js";
import {
    changeLockedBalance,
    debitAvailableWallet,
} from "../../auction/wallet.ledger.service.js";
import { notifyCompanyMembers, notifyUser } from "../../notifications/user.notification.service.js";
import { toDecimal } from "../../auction/money.js";
import { computeShippingAmount, quoteOrderShipping, resolveDeliveryAddress } from "../../shipping/shipping.service.js";

const ESCROW_PERIOD_MS = 7 * 24 * 60 * 60 * 1000;
const PURCHASER_ROLES = new Set(["BUYER", "ADMIN", "OWNER"]);

const lockListing = (tx, listingId) =>
    tx.$queryRaw`SELECT "id" FROM "Listing" WHERE "id" = ${listingId}::uuid FOR UPDATE`;

const payPurchaseOrder = async ({
    orderId,
    userId,
    companyId,
    addressId = null,
    db = prisma,
    now = new Date(),
}) => {
    const outcome = await db.$transaction(async (tx) => {
        const orderBeforeLock = await tx.order.findUnique({
            where: { id: orderId },
            select: { listingId: true, purchaseRequestId: true },
        });
        if (!orderBeforeLock) {
            throw generateError("Order not found", 404);
        }

        await lockListing(tx, orderBeforeLock.listingId);
        await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderId}::uuid FOR UPDATE`;
        if (orderBeforeLock.purchaseRequestId) {
            await tx.$queryRaw`SELECT "id" FROM "PurchaseRequest" WHERE "id" = ${orderBeforeLock.purchaseRequestId}::uuid FOR UPDATE`;
        }

        const [user, order] = await Promise.all([
            tx.user.findUnique({
                where: { id: userId },
                include: {
                    roles: { select: { name: true } },
                    company: { select: { isPlatformAccount: true } },
                },
            }),
            tx.order.findUnique({
                where: { id: orderId },
                include: { purchaseRequest: true, listing: true },
            }),
        ]);

        if (!order) {
            throw generateError("Order not found", 404);
        }
        if (
            !user ||
            user.status !== "ACTIVE" ||
            user.companyId !== companyId ||
            user.company?.isPlatformAccount ||
            !user.roles.some(({ name }) => PURCHASER_ROLES.has(name))
        ) {
            throw generateError("An active buyer company member is required", 403);
        }
        if (order.buyerCompanyId !== companyId) {
            throw generateError("Only the purchasing company can pay for this order", 403);
        }
        if (order.status !== "AWAITING_PAYMENT" || !order.purchaseRequest) {
            throw generateError("This order is not awaiting fixed-price payment", 409);
        }
        if (
            order.purchaseRequest.status !== "APPROVED" ||
            !order.purchaseRequest.paymentDeadline ||
            order.purchaseRequest.paymentDeadline <= now
        ) {
            throw generateError("The purchase request payment deadline has expired", 409);
        }

        const inventoryUnavailable = order.purchaseRequest.inventoryReserved
            ? order.listing.reservedQuantity.lessThan(order.quantity)
            : order.listing.availableQuantity.lessThan(order.quantity);
        if (order.listing.status !== "PUBLISHED" || inventoryUnavailable) {
            if (order.purchaseRequest.inventoryReserved) {
                const released = await tx.listing.updateMany({
                    where: {
                        id: order.listingId,
                        reservedQuantity: { gte: order.quantity },
                    },
                    data: {
                        availableQuantity: { increment: order.quantity },
                        reservedQuantity: { decrement: order.quantity },
                    },
                });
                if (released.count !== 1) {
                    throw generateError("Reserved inventory is inconsistent", 409);
                }
            }
            await tx.purchaseRequest.update({
                where: { id: order.purchaseRequestId },
                data: { status: "EXPIRED", inventoryReserved: false },
            });
            await tx.order.update({
                where: { id: order.id },
                data: { status: "CANCELLED" },
            });
            await notifyUser(tx, order.buyerUserId, {
                eventKey: `purchase-request-inventory-expired:${order.purchaseRequestId}`,
                type: "PURCHASE_REQUEST_EXPIRED",
                message: "The approved purchase could not be completed because the listing is no longer available.",
                resourceType: "PurchaseRequest",
                resourceId: order.purchaseRequestId,
            });
            await notifyCompanyMembers(tx, order.sellerCompanyId, {
                eventKey: `purchase-request-inventory-expired:${order.purchaseRequestId}`,
                type: "PURCHASE_REQUEST_EXPIRED",
                message: "An approved purchase request could not be completed because the listing inventory changed.",
                resourceType: "PurchaseRequest",
                resourceId: order.purchaseRequestId,
            });
            return { expired: true };
        }

        const { wallet: platformWallet } = await getPlatformWallet(tx);
        let total = order.amount;

        if (order.listing.shippingResponsibility === "PLATFORM") {
            const delivery = await resolveDeliveryAddress(tx, { userId, addressId });
            const productAmount = order.amount.minus(order.shippingAmount);
            const shipping = computeShippingAmount({
                quantity: order.quantity,
                unit: order.listing.unit,
                destination: delivery.destination,
            });
            total = productAmount.plus(shipping.amount);
            await tx.order.update({
                where: { id: order.id },
                data: {
                    amount: total,
                    shippingAmount: shipping.amount,
                    shippingBundles: shipping.bundles,
                    shippingBundlePrice: shipping.bundlePrice,
                    shippingFee: shipping.amount,
                    deliveryAddressId: delivery.address.id,
                    deliveryAddress: delivery.snapshot,
                },
            });
        }

        const isLegacyReservation = order.purchaseRequest.inventoryReserved;
        const quantityConsumed = await tx.listing.updateMany({
            where: {
                id: order.listingId,
                status: "PUBLISHED",
                ...(isLegacyReservation
                    ? { reservedQuantity: { gte: order.quantity } }
                    : { availableQuantity: { gte: order.quantity } }),
            },
            data: isLegacyReservation
                ? {
                    reservedQuantity: { decrement: order.quantity },
                    ...(order.listing.availableQuantity.isZero() &&
                        order.listing.reservedQuantity.equals(order.quantity) && { status: "SOLD" }),
                }
                : {
                    availableQuantity: { decrement: order.quantity },
                    ...(order.listing.availableQuantity.equals(order.quantity) && { status: "SOLD" }),
                },
        });
        if (quantityConsumed.count !== 1) {
            throw generateError("Listing inventory changed before payment", 409);
        }

        await debitAvailableWallet(tx, {
            companyId,
            amount: total,
            type: "FIXED_PRICE_PAYMENT",
            idempotencyKey: `fixed-price-order:${order.id}:buyer-debit`,
            description: "Fixed-price purchase payment",
            actorUserId: user.id,
            orderId: order.id,
        });
        await changeLockedBalance(tx, {
            walletId: platformWallet.id,
            amount: total,
            direction: "INCREASE",
            type: "ESCROW_LOCK",
            idempotencyKey: `fixed-price-order:${order.id}:platform-lock`,
            description: "Lock fixed-price purchase payment in escrow",
            actorUserId: user.id,
            orderId: order.id,
        });

        await tx.purchaseRequest.update({
            where: { id: order.purchaseRequestId },
            data: { status: "PAID" },
        });
        const paidOrder = await tx.order.update({
            where: { id: order.id },
            data: {
                status: "ESCROW",
                escrowAmount: total,
                paidAt: now,
                escrowReleaseAt: new Date(now.getTime() + ESCROW_PERIOD_MS),
                shippingStatus: order.listing.shippingResponsibility === "BUYER" ? "NOT_STARTED" : "PROCESSING",
            },
        });

        const otherApproved = await tx.purchaseRequest.findMany({
            where: {
                listingId: order.listingId,
                id: { not: order.purchaseRequestId },
                status: "APPROVED",
            },
            select: {
                id: true,
                buyerUserId: true,
                requestedQuantity: true,
                inventoryReserved: true,
                order: { select: { id: true } },
            },
        });
        const remainingQuantity = isLegacyReservation
            ? order.listing.availableQuantity
            : order.listing.availableQuantity.minus(order.quantity);
        const staleRequests = order.listing.type === "FIXED"
            ? otherApproved
            : otherApproved.filter((request) =>
                !request.inventoryReserved &&
                (
                    remainingQuantity.lessThanOrEqualTo(0) ||
                    request.requestedQuantity.greaterThan(remainingQuantity)
                )
            );

        for (const staleRequest of staleRequests) {
            await tx.purchaseRequest.update({
                where: { id: staleRequest.id },
                data: { status: "EXPIRED" },
            });
            if (staleRequest.order) {
                await tx.order.update({
                    where: { id: staleRequest.order.id },
                    data: { status: "CANCELLED" },
                });
            }
            await notifyUser(tx, staleRequest.buyerUserId, {
                eventKey: `purchase-request-inventory-expired:${staleRequest.id}`,
                type: "PURCHASE_REQUEST_EXPIRED",
                message: "The listing inventory was purchased before your approved order was paid.",
                resourceType: "PurchaseRequest",
                resourceId: staleRequest.id,
                payload: { remainingQuantity: remainingQuantity.toString() },
            });
        }

        if (order.listing.type === "FIXED" || remainingQuantity.lessThanOrEqualTo(0)) {
            const pendingRequests = await tx.purchaseRequest.findMany({
                where: {
                    listingId: order.listingId,
                    id: { not: order.purchaseRequestId },
                    status: { in: ["PENDING", "PRICE_CHANGE_PENDING"] },
                },
                select: { id: true, buyerUserId: true },
            });
            for (const pendingRequest of pendingRequests) {
                await tx.purchaseRequest.update({
                    where: { id: pendingRequest.id },
                    data: { status: "EXPIRED" },
                });
                await notifyUser(tx, pendingRequest.buyerUserId, {
                    eventKey: `purchase-request-inventory-expired:${pendingRequest.id}`,
                    type: "PURCHASE_REQUEST_EXPIRED",
                    message: "The listing was sold before your purchase request could be reviewed.",
                    resourceType: "PurchaseRequest",
                    resourceId: pendingRequest.id,
                });
            }
        }

        await notifyUser(tx, order.buyerUserId, {
            eventKey: `fixed-price-order-paid:${order.id}`,
            type: "ORDER_PAYMENT_CONFIRMED",
            message: "Your fixed-price order payment was confirmed and the funds are held in escrow.",
            resourceType: "Order",
            resourceId: order.id,
            payload: { amount: total.toString(), escrowReleaseAt: paidOrder.escrowReleaseAt.toISOString() },
        });
        await notifyCompanyMembers(tx, order.sellerCompanyId, {
            eventKey: `fixed-price-order-paid:${order.id}`,
            type: "ORDER_PAYMENT_CONFIRMED",
            message: "A buyer paid for your listing. The funds are held in escrow.",
            resourceType: "Order",
            resourceId: order.id,
        });

        return { order: paidOrder };
    });

    if (outcome.expired) {
        throw generateError("The listing is no longer available; this order has expired", 409);
    }

    return outcome.order;
};

const quotePurchaseOrderPayment = async ({
    orderId,
    userId,
    companyId,
    addressId = null,
    db = prisma,
    now = new Date(),
}) => {
    const [user, order] = await Promise.all([
        db.user.findUnique({
            where: { id: userId },
            include: {
                roles: { select: { name: true } },
                company: { select: { isPlatformAccount: true } },
            },
        }),
        db.order.findUnique({
            where: { id: orderId },
            include: {
                purchaseRequest: true,
                listing: { select: { unit: true, shippingResponsibility: true } },
            },
        }),
    ]);

    if (!order) {
        throw generateError("Order not found", 404);
    }
    if (
        !user ||
        user.status !== "ACTIVE" ||
        user.companyId !== companyId ||
        user.company?.isPlatformAccount ||
        !user.roles.some(({ name }) => PURCHASER_ROLES.has(name))
    ) {
        throw generateError("An active buyer company member is required", 403);
    }
    if (order.buyerCompanyId !== companyId) {
        throw generateError("Only the purchasing company can pay for this order", 403);
    }
    if (order.status !== "AWAITING_PAYMENT" || !order.purchaseRequest) {
        throw generateError("This order is not awaiting fixed-price payment", 409);
    }
    if (
        order.purchaseRequest.status !== "APPROVED" ||
        !order.purchaseRequest.paymentDeadline ||
        order.purchaseRequest.paymentDeadline <= now
    ) {
        throw generateError("The purchase request payment deadline has expired", 409);
    }

    const productAmount = order.amount.minus(order.shippingAmount);
    if (order.listing.shippingResponsibility !== "PLATFORM") {
        return {
            productAmount,
            shippingAmount: toDecimal(0),
            bundles: 0,
            bundlePrice: toDecimal(0),
            weightKg: toDecimal(0),
            total: order.amount,
            deliveryAddress: null,
            platformShips: false,
        };
    }

    const quote = await quoteOrderShipping(db, {
        userId,
        addressId,
        quantity: order.quantity,
        unit: order.listing.unit,
        productAmount,
    });
    return {
        productAmount: quote.productAmount,
        shippingAmount: quote.shipping.amount,
        bundles: quote.shipping.bundles,
        bundlePrice: quote.shipping.bundlePrice,
        weightKg: quote.shipping.weightKg,
        total: quote.total,
        deliveryAddress: quote.delivery.snapshot,
        platformShips: true,
    };
};

export { payPurchaseOrder, quotePurchaseOrderPayment };
