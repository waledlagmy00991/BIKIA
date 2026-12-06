import { createPurchaseRequestService } from "./create.purchase.request.service.js";
import asyncWrapper from "../../../middlewares/async.wrapper.js";
import generateError from "../../../utils/generate.error.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const createPurchaseRequestController = asyncWrapper(async (req, res) => {
    const { listingId, requestedQuantity } = req.body;
    const { userId, companyId, roles } = req.userData;
    if (typeof listingId !== "string" || !UUID_PATTERN.test(listingId)) {
        throw generateError("listingId must be a valid UUID", 400);
    }

    const purchaseRequest = await createPurchaseRequestService({
        listingId,
        requestedQuantity,
        noteToSeller: req.body.noteToSeller,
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