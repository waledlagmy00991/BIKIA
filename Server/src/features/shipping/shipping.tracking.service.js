import { prisma } from "../../config/db.js";
import generateError from "../../utils/generate.error.js";

const TRACKING_TOKEN_PATTERN = /^[A-Za-z0-9_-]{8,32}$/;

const SHIPMENT_STATUSES = new Set([
    "NOT_STARTED",
    "PROCESSING",
    "SHIPPED",
    "DELIVERED",
]);

const trackShipment = async ({ token, db = prisma }) => {
    if (typeof token !== "string" || !TRACKING_TOKEN_PATTERN.test(token)) {
        throw generateError("Shipment not found", 404);
    }

    const order = await db.order.findUnique({
        where: { trackingToken: token },
        include: {
            listing: {
                select: {
                    title: true,
                    governorate: true,
                    city: true,
                    unit: true,
                },
            },
            buyerCompany: { select: { city: true, country: true } },
        },
    });

    if (!order) {
        throw generateError("Shipment not found", 404);
    }

    const snapshot = order.productSnapshot && typeof order.productSnapshot === "object"
        ? order.productSnapshot
        : {};

    return {
        trackingToken: order.trackingToken,
        status: order.status,
        shippingStatus: SHIPMENT_STATUSES.has(order.shippingStatus) ? order.shippingStatus : "NOT_STARTED",
        shippingCarrier: order.shippingCarrier ?? null,
        trackingNumber: order.trackingNumber ?? null,
        trackingUrl: order.trackingUrl ?? null,
        shippingFee: order.shippingFee?.toString() ?? "0",
        amount: order.amount?.toString() ?? "0",
        quantity: order.quantity?.toString() ?? "0",
        unit: order.listing?.unit ?? snapshot.unit ?? "",
        item: {
            title: snapshot.title ?? order.listing?.title ?? "",
        },
        origin: {
            city: order.listing?.city ?? "",
            governorate: order.listing?.governorate ?? "",
        },
        destination: {
            city: order.buyerCompany?.city ?? "",
            country: order.buyerCompany?.country ?? "",
        },
        paidAt: order.paidAt ?? null,
        shippedAt: order.shippedAt ?? null,
        deliveredAt: order.deliveredAt ?? null,
        createdAt: order.createdAt,
    };
};

export { trackShipment };
