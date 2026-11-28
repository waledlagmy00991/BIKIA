import asyncWrapper from "../../../middlewares/async.wrapper.js";
import { cancelPurchaseRequestService } from "./cancel.purchase.request.service.js";

const cancelPurchaseRequestController = asyncWrapper(async (req, res) => {

    const purchaseRequestId = req.params.requestId;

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
