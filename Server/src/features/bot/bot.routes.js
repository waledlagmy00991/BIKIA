import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { optionalAccessToken } from "../../middlewares/verify.tokens.js";
import validateSchema from "../../middlewares/validate.schema.js";
import asyncWrapper from "../../middlewares/async.wrapper.js";
import generateError from "../../utils/generate.error.js";
import { handleBotMessage } from "./bot.assistant.service.js";
import { addSessionMedia, clearSessionMedia } from "./bot.media.store.js";

const router = Router();

const botMediaUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 50 * 1024 * 1024, files: 12 },
});

const sendBotMessageSchema = z.object({
    sessionId: z.string().trim().min(1, "sessionId is required").max(128, "sessionId is too long"),
    text: z.string().trim().max(4000, "Message is too long").optional().default(""),
    button: z.string().trim().max(200, "button is too long").optional(),
    locale: z.enum(["ar", "en"]).optional(),
}).strict();

const sendMessageController = asyncWrapper(async (req, res) => {
    const { sessionId, text, button, locale } = req.body;
    const [, token] = (req.headers.authorization || "").split(" ");

    const account = req.userData
        ? {
              user_id: req.userData.userId,
              roles: req.userData.roles,
              company_id: req.userData.companyId,
              token,
          }
        : null;

    const payload = await handleBotMessage({
        sessionId,
        text,
        button,
        locale,
        account,
    });

    if (!payload) {
        throw generateError("Chat service is unavailable", 503);
    }

    res.status(200).json({ success: true, data: payload });
});

router.use(optionalAccessToken);

router.post(
    "/media",
    botMediaUpload.fields([
        { name: "images", maxCount: 10 },
        { name: "videos", maxCount: 2 },
    ]),
    asyncWrapper(async (req, res) => {
        const sessionId = String(req.body?.sessionId ?? "").trim();
        if (!sessionId) throw generateError("sessionId is required", 400);

        const images = req.files?.images || [];
        const videos = req.files?.videos || [];
        const counts = addSessionMedia(sessionId, { images, videos });

        return res.status(200).json({
            success: true,
            data: counts,
        });
    })
);

router.delete(
    "/media/:sessionId",
    asyncWrapper(async (req, res) => {
        const sessionId = String(req.params.sessionId ?? "").trim();
        if (sessionId) clearSessionMedia(sessionId);
        return res.status(200).json({ success: true });
    })
);

router.post("/message", validateSchema(sendBotMessageSchema), sendMessageController);

export default router;
