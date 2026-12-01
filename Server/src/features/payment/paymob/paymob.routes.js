import { Router } from "express";
import paymobWebhookController from "./paymob.webhook.controller.js";

const router = Router();

router.post("/webhook", paymobWebhookController);

export default router;
