import { Router } from "express";
import { verifyAccessToken } from "../../middlewares/verify.tokens.js";
import {
    deleteNotificationController,
    listNotificationsController,
    markAllNotificationsReadController,
    markNotificationReadController,
    unreadCountController,
} from "./notification.controller.js";

const router = Router();

router.use(verifyAccessToken);
router.get("/", listNotificationsController);
router.get("/unread-count", unreadCountController);
router.patch("/read-all", markAllNotificationsReadController);
router.patch("/:notificationId/read", markNotificationReadController);
router.delete("/:notificationId", deleteNotificationController);

export default router;
