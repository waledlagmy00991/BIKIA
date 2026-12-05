import { Router } from "express";
import { verifyAccessToken } from "../../middlewares/verify.tokens.js";
import {
    listNotificationsController,
    markAllNotificationsReadController,
    markNotificationReadController,
} from "./notification.controller.js";

const router = Router();

router.use(verifyAccessToken);
router.get("/", listNotificationsController);
router.patch("/read-all", markAllNotificationsReadController);
router.patch("/:notificationId/read", markNotificationReadController);

export default router;
