
import { approvePurchaseRequestService } from "./approve.purchase.request.service.js";
import asyncWrapper from "../../../middlewares/async.wrapper.js";

const approvePurchaseRequestController = asyncWrapper(async (req, res) => {
    const { requestId } = req.params;
    const { userId, companyId, roles } = req.userData;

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
