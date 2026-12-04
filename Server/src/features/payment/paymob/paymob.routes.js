import { Router } from "express";
import paymobWebhookController, { paymobRedirectCallbackController } from "./paymob.webhook.controller.js";

const router = Router();

router.post("/webhook", paymobWebhookController);
router.get("/callback", paymobRedirectCallbackController);

export default router;
