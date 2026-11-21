import { createPurchaseRequestService } from "./createPurchaseRequestService.js";
import asyncWrapper from "../../../middlewares/asyncWrapper.js";
const createPurchaseRequestController = asyncWrapper(async (req, res) => {
    const { listingId, requestedQuantity } = req.body;
    const { userId, companyId, roles } = req.userData;

    const purchaseRequest = await createPurchaseRequestService({
        listingId,
        requestedQuantity,
        userId,
        companyId,
        roles,
    });

    return res.status(201).json({
        success: true,
        message: "Purchase request created successfully",
        data: purchaseRequest,
    });
})

export { createPurchaseRequestController };