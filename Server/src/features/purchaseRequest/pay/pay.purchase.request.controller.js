import asyncWrapper from "../../../middlewares/async.wrapper.js";
import generateError from "../../../utils/generate.error.js";
import { prisma } from "../../../config/db.js";
import { payPurchaseOrder } from "./pay.purchase.request.service.js";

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
    });

    return res.status(200).json({
        success: true,
        message: "Order paid successfully",
        data: paidOrder,
    });
});

export { payPurchaseRequestController };
