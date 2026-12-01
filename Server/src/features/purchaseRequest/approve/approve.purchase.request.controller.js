
import { approvePurchaseRequestService } from "./approve.purchase.request.service.js";
import asyncWrapper from "../../../middlewares/async.wrapper.js";
import generateError from "../../../utils/generate.error.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const approvePurchaseRequestController = asyncWrapper(async (req, res) => {
    const { requestId } = req.params;
    const { userId, companyId, roles } = req.userData;
    if (!UUID_PATTERN.test(requestId)) {
        throw generateError("requestId must be a valid UUID", 400);
    }

    const purchaseRequest = await approvePurchaseRequestService({
        requestId,
        userId,
        companyId,
        roles,
    });

    return res.status(200).json({
        success: true,
        message: "Purchase request approved successfully",
        data: purchaseRequest,
    });
});

export { approvePurchaseRequestController };
