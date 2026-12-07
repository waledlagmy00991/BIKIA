import asyncWrapper from "../../../middlewares/async.wrapper.js";
import generateError from "../../../utils/generate.error.js";
import { prisma } from "../../../config/db.js";
import { payPurchaseOrder, quotePurchaseOrderPayment } from "./pay.purchase.request.service.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const payPurchaseRequestController = asyncWrapper(async (req, res) => {
    const { requestId } = req.params;
    const { userId, companyId } = req.userData;
    if (!UUID_PATTERN.test(requestId)) {
        throw generateError("requestId must be a valid UUID", 400);
    }

    const order = await prisma.order.findUnique({
        where: { purchaseRequestId: requestId },
        select: { id: true },
    });
    if (!order) {
        throw generateError("Purchase request not found", 404);
    }

    const paidOrder = await payPurchaseOrder({
        orderId: order.id,
        userId,
        companyId,
        addressId: typeof req.body?.addressId === "string" ? req.body.addressId : null,
    });

    return res.status(200).json({
        success: true,
        message: "Order paid successfully",
        data: paidOrder,
    });
});

const serializeQuote = (quote) => ({
    productAmount: Number(quote.productAmount),
    shippingAmount: Number(quote.shippingAmount),
    bundles: quote.bundles,
    bundlePrice: Number(quote.bundlePrice),
    weightKg: Number(quote.weightKg),
    total: Number(quote.total),
    deliveryAddress: quote.deliveryAddress,
    platformShips: quote.platformShips === true,
});

const quotePurchaseRequestPaymentController = asyncWrapper(async (req, res) => {
    const { requestId } = req.params;
    const { userId, companyId } = req.userData;
    if (!UUID_PATTERN.test(requestId)) {
        throw generateError("requestId must be a valid UUID", 400);
    }

    const order = await prisma.order.findUnique({
        where: { purchaseRequestId: requestId },
        select: { id: true },
    });
    if (!order) {
        throw generateError("Purchase request not found", 404);
    }

    const quote = await quotePurchaseOrderPayment({
        orderId: order.id,
        userId,
        companyId,
        addressId: typeof req.query?.addressId === "string" ? req.query.addressId : null,
    });

    return res.status(200).json({
        success: true,
        data: serializeQuote(quote),
    });
});

export { payPurchaseRequestController, quotePurchaseRequestPaymentController };
