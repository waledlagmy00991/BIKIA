import { Router } from "express";
import { verifyAccessToken } from "../../middlewares/verify.tokens.js";
import {
    deleteNotificationController,
    getUnreadCountController,
    listNotificationsController,
    markAllNotificationsReadController,
    markNotificationReadController,
} from "./notification.controller.js";

const router = Router();

router.use(verifyAccessToken);
router.get("/unread-count", getUnreadCountController);
router.get("/", listNotificationsController);
router.patch("/read-all", markAllNotificationsReadController);
router.patch("/:notificationId/read", markNotificationReadController);
router.delete("/:notificationId", deleteNotificationController);

export default router;
