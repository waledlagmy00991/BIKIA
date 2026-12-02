import asyncWrapper from "../../../middlewares/async.wrapper.js";
import { cancelPurchaseRequestService } from "./cancel.purchase.request.service.js";
import generateError from "../../../utils/generate.error.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const cancelPurchaseRequestController = asyncWrapper(async (req, res) => {

    const purchaseRequestId = req.params.requestId;
    if (!UUID_PATTERN.test(purchaseRequestId)) {
        throw generateError("requestId must be a valid UUID", 400);
    }

    const companyId = req.userData.companyId;

    const cancelledRequest = await cancelPurchaseRequestService({
        purchaseRequestId,
        companyId,
    });

    return res.status(200).json({
        success: true,
        message: "Purchase Request cancelled successfully",
        data: cancelledRequest,
    });
});

export { cancelPurchaseRequestController };
