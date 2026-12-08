import { Router } from "express";
import { z } from "zod";
import { verifyAccessToken } from "../../middlewares/verify.tokens.js";
import validateSchema from "../../middlewares/validate.schema.js";
import asyncWrapper from "../../middlewares/async.wrapper.js";
import generateError from "../../utils/generate.error.js";

const router = Router();

// Where the barter bot listens. Override with BARTER_BOT_URL when it runs elsewhere.
const BOT_URL = (process.env.BARTER_BOT_URL || "http://127.0.0.1:8080").replace(/\/+$/, "");
const BOT_TIMEOUT_MS = 20000;

const sendBotMessageSchema = z.object({
    sessionId: z.string().trim().min(1, "sessionId is required").max(128, "sessionId is too long"),
    text: z.string().trim().max(4000, "Message is too long").optional().default(""),
    button: z.string().trim().max(200, "button is too long").optional(),
}).strict();

const sendMessageController = asyncWrapper(async (req, res) => {
    const { sessionId, text, button } = req.body;
    const [, token] = (req.headers.authorization || "").split(" ");

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), BOT_TIMEOUT_MS);

    let answer;
    try {
        answer = await fetch(`${BOT_URL}/message`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                session_id: sessionId,
                text,
                ...(button ? { button } : {}),
                account: {
                    user_id: req.userData.userId,
                    roles: req.userData.roles,
                    company_id: req.userData.companyId,
                    token,
                },
            }),
            signal: controller.signal,
        });
    } catch {
        throw generateError("Chat service is unavailable", 503);
    } finally {
        clearTimeout(timer);
    }

    let payload = null;
    try {
        payload = await answer.json();
    } catch {
        payload = null;
    }

    if (answer.status === 400) {
        throw generateError(payload?.error || "Invalid message", 400);
    }

    if (!answer.ok) {
        throw generateError("Chat service rejected the message", 502);
    }

    res.status(200).json({ success: true, data: payload });
});

router.use(verifyAccessToken);
router.post("/message", validateSchema(sendBotMessageSchema), sendMessageController);

export default router;
