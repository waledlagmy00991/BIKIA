import asyncWrapper from "../../middlewares/async.wrapper.js";
import generateError from "../../utils/generate.error.js";
import {
    getCompanyOrder,
    getCompanyOrders,
    openOrderDispute,
    updateOrderShipping,
    confirmOrderDelivery,
} from "./order.service.js";
import { payPurchaseOrder } from "../purchaseRequest/pay/pay.purchase.request.service.js";
import { reportOrderNotReceived } from "../support/support.service.js";

const ORDER_STATUSES = new Set([
    "AWAITING_PAYMENT",
    "ESCROW",
    "DISPUTED",
    "COMPLETED",
    "REFUNDED",
    "CANCELLED",
]);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const requireOrderId = (value) => {
    if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
        throw generateError("orderId must be a valid UUID", 400);
    }
    return value;
};

const listOrdersController = asyncWrapper(async (req, res) => {
    if (req.query.status && !ORDER_STATUSES.has(req.query.status)) {
        throw generateError("Invalid order status", 400);
    }

    const data = await getCompanyOrders({
        userId: req.userData.userId,
        companyId: req.userData.companyId,
        roles: req.userData.roles,
        status: req.query.status,
        page: req.query.page,
        limit: req.query.limit,
        personal: req.query.scope === "personal",
    });

    res.status(200).json({ success: true, data });
});

const getOrderController = asyncWrapper(async (req, res) => {
    const data = await getCompanyOrder({
        orderId: requireOrderId(req.params.orderId),
        userId: req.userData.userId,
        companyId: req.userData.companyId,
    });

    res.status(200).json({ success: true, data });
});

const openOrderDisputeController = asyncWrapper(async (req, res) => {
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    if (!reason || reason.length > 2000) {
        throw generateError("A dispute reason between 1 and 2000 characters is required", 400);
    }

    const data = await openOrderDispute({
        orderId: requireOrderId(req.params.orderId),
        userId: req.userData.userId,
        companyId: req.userData.companyId,
        reason,
    });

    res.status(201).json({ success: true, data });
});

const payOrderController = asyncWrapper(async (req, res) => {
    const data = await payPurchaseOrder({
        orderId: requireOrderId(req.params.orderId),
        userId: req.userData.userId,
        companyId: req.userData.companyId,
    });
    res.status(200).json({ success: true, data });
});

const updateOrderShippingController = asyncWrapper(async (req, res) => {
    const { shippingStatus, carrier, trackingNumber, trackingUrl } = req.body ?? {};
    if (!["PROCESSING", "SHIPPED"].includes(shippingStatus)) {
        throw generateError("shippingStatus must be PROCESSING or SHIPPED", 400);
    }
    if (carrier !== undefined && (typeof carrier !== "string" || carrier.trim().length > 120)) {
        throw generateError("carrier must be a string of at most 120 characters", 400);
    }
    if (
        trackingNumber !== undefined &&
        (typeof trackingNumber !== "string" || trackingNumber.trim().length > 200)
    ) {
        throw generateError("trackingNumber must be a string of at most 200 characters", 400);
    }
    if (trackingUrl !== undefined) {
        if (typeof trackingUrl !== "string" || trackingUrl.length > 2048) {
            throw generateError("trackingUrl must be an HTTPS URL of at most 2048 characters", 400);
        }
        let url;
        try {
            url = new URL(trackingUrl);
        } catch {
            throw generateError("trackingUrl must be a valid HTTPS URL", 400);
        }
        if (url.protocol !== "https:" || url.username || url.password) {
            throw generateError("trackingUrl must be a valid HTTPS URL", 400);
        }
    }

    const data = await updateOrderShipping({
        orderId: requireOrderId(req.params.orderId),
        userId: req.userData.userId,
        companyId: req.userData.companyId,
        shippingStatus,
        carrier: carrier?.trim(),
        trackingNumber: trackingNumber?.trim(),
        trackingUrl,
    });
    res.status(200).json({ success: true, data });
});

const confirmOrderDeliveryController = asyncWrapper(async (req, res) => {
    const data = await confirmOrderDelivery({
        orderId: requireOrderId(req.params.orderId),
        userId: req.userData.userId,
        companyId: req.userData.companyId,
    });
    res.status(200).json({ success: true, data });
});

const reportOrderNotReceivedController = asyncWrapper(async (req, res) => {
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    if (!reason || reason.length > 2000) {
        throw generateError("A reason between 1 and 2000 characters is required", 400);
    }

    const data = await reportOrderNotReceived({
        orderId: requireOrderId(req.params.orderId),
        userId: req.userData.userId,
        companyId: req.userData.companyId,
        reason,
    });
    res.status(201).json({ success: true, data });
});

export {
    confirmOrderDeliveryController,
    getOrderController,
    listOrdersController,
    openOrderDisputeController,
    payOrderController,
    reportOrderNotReceivedController,
    updateOrderShippingController,
};
