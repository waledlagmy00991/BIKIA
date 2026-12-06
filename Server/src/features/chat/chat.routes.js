import { Router } from "express";
import { verifyAccessToken } from "../../middlewares/verify.tokens.js";
import validateSchema from "../../middlewares/validate.schema.js";
import sendChatMessageSchema from "./chat.validator.js";
import {
    getConversationController,
    listConversationsController,
    sendChatMessageController,
} from "./chat.controller.js";

const router = Router();

router.use(verifyAccessToken);

router.get("/", listConversationsController);
router.get("/orders/:orderId", getConversationController);
router.post("/orders/:orderId/messages", validateSchema(sendChatMessageSchema), sendChatMessageController);

export default router;
