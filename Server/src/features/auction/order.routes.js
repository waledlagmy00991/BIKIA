import { Router } from "express";
import { verifyAccessToken } from "../../middlewares/verify.tokens.js";
import {
    confirmOrderDeliveryController,
    getOrderController,
    listOrdersController,
    openOrderDisputeController,
    payOrderController,
    reportOrderNotReceivedController,
    updateOrderShippingController,
} from "./order.controller.js";
import allowedTo from "../../middlewares/allowed.to.js";

const router = Router();

router.use(verifyAccessToken);
router.get("/", listOrdersController);
router.post("/:orderId/pay", allowedTo("BUYER", "ADMIN", "OWNER"), payOrderController);
router.get("/:orderId", getOrderController);
router.post("/:orderId/disputes", openOrderDisputeController);
router.patch(
    "/:orderId/shipping",
    allowedTo("SELLER", "ADMIN", "OWNER", "SITE_ADMIN"),
    updateOrderShippingController
);
router.patch("/:orderId/delivery/confirm", allowedTo("BUYER", "ADMIN", "OWNER"), confirmOrderDeliveryController);
router.post(
    "/:orderId/not-received",
    allowedTo("BUYER", "ADMIN", "OWNER"),
    reportOrderNotReceivedController
);

export default router;
