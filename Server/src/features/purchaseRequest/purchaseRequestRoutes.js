import express from "express";
import { createPurchaseRequestController } from "./create/purchaseRequestController.js";
import { approvePurchaseRequestController } from "./approve/approvePurchaseRequestController.js";
import { cancelPurchaseRequestController } from "./cancel/cancelPurchaseRequestController.js";
import { verifyAccessToken } from "../../middlewares/verifyTokens.js";

const router = express.Router();

// Create Purchase Request
router.post("/", verifyAccessToken, createPurchaseRequestController);

// Approve Purchase Request
router.patch("/:requestId/approve", verifyAccessToken, approvePurchaseRequestController);

// Cancel Purchase Request
router.patch("/:requestId/cancel", verifyAccessToken, cancelPurchaseRequestController);

export default router;