import express from "express";
import { listPurchaseRequestsController } from "./list/list.purchase.requests.controller.js";
import { createPurchaseRequestController } from "./create/purchase.request.controller.js";
import { approvePurchaseRequestController } from "./approve/approve.purchase.request.controller.js";
import { cancelPurchaseRequestController } from "./cancel/cancel.purchase.request.controller.js";
import { rejectPurchaseRequestController } from "./reject/reject.purchase.request.controller.js";
import { payPurchaseRequestController, quotePurchaseRequestPaymentController } from "./pay/pay.purchase.request.controller.js";
import { verifyAccessToken } from "../../middlewares/verify.tokens.js";
import allowedTo from "../../middlewares/allowed.to.js";

const router = express.Router();

router.use(verifyAccessToken);
// List buyer/seller Purchase Requests for Dashboard
router.get("/", allowedTo("BUYER", "SELLER", "ADMIN", "OWNER"), listPurchaseRequestsController);

// Create Purchase Request
router.post("/", allowedTo("BUYER", "ADMIN", "OWNER"), createPurchaseRequestController);

// Approve Purchase Request
router.patch("/:requestId/approve", allowedTo("SELLER", "ADMIN", "OWNER"), approvePurchaseRequestController);
router.patch("/:requestId/reject", allowedTo("SELLER", "ADMIN", "OWNER"), rejectPurchaseRequestController);

// Cancel Purchase Request
router.patch("/:requestId/cancel", allowedTo("BUYER", "ADMIN", "OWNER"), cancelPurchaseRequestController);

// Pay approved Purchase Request (fixed-price orders)
router.patch("/:requestId/pay", allowedTo("BUYER", "ADMIN", "OWNER"), payPurchaseRequestController);
router.get("/:requestId/pay-quote", allowedTo("BUYER", "ADMIN", "OWNER"), quotePurchaseRequestPaymentController);

export default router;