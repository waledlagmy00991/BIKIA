import asyncWrapper from "../../../middlewares/async.wrapper.js";
import generateError from "../../../utils/generate.error.js";
import { rejectPurchaseRequestService } from "./reject.purchase.request.service.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const rejectPurchaseRequestController = asyncWrapper(async (req, res) => {
    if (!UUID_PATTERN.test(req.params.requestId)) {
        throw generateError("requestId must be a valid UUID", 400);
    }
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
    if (!reason || reason.length > 2000) {
        throw generateError("A rejection reason between 1 and 2000 characters is required", 400);
    }

    const data = await rejectPurchaseRequestService({
        requestId: req.params.requestId,
        userId: req.userData.userId,
        companyId: req.userData.companyId,
        roles: req.userData.roles,
        reason,
    });

    res.status(200).json({
        success: true,
        message: "Purchase request rejected successfully",
        data,
    });
});

export { rejectPurchaseRequestController };
