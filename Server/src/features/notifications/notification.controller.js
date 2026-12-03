import { z } from "zod";
import asyncWrapper from "../../middlewares/async.wrapper.js";
import generateError from "../../utils/generate.error.js";
import {
    deleteNotification,
    getUnreadCount,
    listNotifications,
    markAllNotificationsRead,
    markNotificationRead,
} from "./notification.service.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const notificationQuerySchema = z.object({
    page: z.coerce.number().int().safe().min(1).optional(),
    limit: z.coerce.number().int().safe().min(1).max(100).optional(),
    unreadOnly: z.enum(["true", "false"]).optional(),
    unread: z.enum(["true", "false"]).optional(),
}).refine(
    (query) => query.unreadOnly === undefined || query.unread === undefined,
    { message: "Use unreadOnly instead of combining unread filters" }
);

const requireNotificationId = (value) => {
    if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
        throw generateError("notificationId must be a valid UUID", 400);
    }
    return value;
};

const listNotificationsController = asyncWrapper(async (req, res) => {
    const parsed = notificationQuerySchema.safeParse(req.query);
    if (!parsed.success) {
        throw generateError(parsed.error.issues[0]?.message || "Invalid notification query", 400);
    }
    const query = parsed.data;
    const unreadValue = query.unreadOnly ?? query.unread;
    const data = await listNotifications({
        userId: req.userData.userId,
        page: query.page,
        limit: query.limit,
        unreadOnly: unreadValue === undefined ? undefined : unreadValue === "true",
    });

    res.status(200).json({ success: true, data });
});

const unreadCountController = asyncWrapper(async (req, res) => {
    const count = await getUnreadCount({ userId: req.userData.userId });
    res.status(200).json({ success: true, data: { unreadCount: count } });
});

const markNotificationReadController = asyncWrapper(async (req, res) => {
    const data = await markNotificationRead({
        userId: req.userData.userId,
        notificationId: requireNotificationId(req.params.notificationId),
    });
    res.status(200).json({ success: true, data });
});

const markAllNotificationsReadController = asyncWrapper(async (req, res) => {
    const data = await markAllNotificationsRead({ userId: req.userData.userId });
    res.status(200).json({ success: true, data });
});

const deleteNotificationController = asyncWrapper(async (req, res) => {
    const data = await deleteNotification({
        userId: req.userData.userId,
        notificationId: requireNotificationId(req.params.notificationId),
    });
    res.status(200).json({ success: true, data });
});

export {
    deleteNotificationController,
    listNotificationsController,
    markAllNotificationsReadController,
    markNotificationReadController,
    unreadCountController,
};
