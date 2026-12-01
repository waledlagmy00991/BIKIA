import express from "express";
import { createPurchaseRequestController } from "./create/purchase.request.controller.js";
import { approvePurchaseRequestController } from "./approve/approve.purchase.request.controller.js";
import { cancelPurchaseRequestController } from "./cancel/cancel.purchase.request.controller.js";
import { rejectPurchaseRequestController } from "./reject/reject.purchase.request.controller.js";
import { verifyAccessToken } from "../../middlewares/verify.tokens.js";
import allowedTo from "../../middlewares/allowed.to.js";

const router = express.Router();

router.use(verifyAccessToken);
// Create Purchase Request
router.post("/", allowedTo("BUYER", "ADMIN", "OWNER"), createPurchaseRequestController);

// Approve Purchase Request
router.patch("/:requestId/approve", allowedTo("SELLER", "ADMIN", "OWNER"), approvePurchaseRequestController);
router.patch("/:requestId/reject", allowedTo("SELLER", "ADMIN", "OWNER"), rejectPurchaseRequestController);

// Cancel Purchase Request
router.patch("/:requestId/cancel", allowedTo("BUYER", "ADMIN", "OWNER"), cancelPurchaseRequestController);

export default router;