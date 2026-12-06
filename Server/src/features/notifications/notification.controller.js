import asyncWrapper from "../../middlewares/async.wrapper.js";
import generateError from "../../utils/generate.error.js";
import {
    deleteNotification,
    getUnreadCount,
    listNotifications,
    markAllNotificationsRead,
    markNotificationRead,
} from "./notification.service.js";
import { getNotificationTemplate, templates } from "./notification.templates.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const requireNotificationId = (value) => {
    if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
        throw generateError("notificationId must be a valid UUID", 400);
    }
    return value;
};

const listNotificationsController = asyncWrapper(async (req, res) => {
    const language = req.query.lang;
    if (language !== undefined && !["en", "ar"].includes(language)) {
        throw generateError("lang must be en or ar", 400);
    }
    let unread;
    if (req.query.unread !== undefined) {
        if (req.query.unread !== "true" && req.query.unread !== "false") {
            throw generateError("unread must be true or false", 400);
        }
        unread = req.query.unread === "true";
    }

    const data = await listNotifications({
        userId: req.userData.userId,
        page: req.query.page,
        limit: req.query.limit,
        unread,
        lang: req.query.lang,
    });

    if (language) {
        data.items = data.items.map((item) => {
            const template = getNotificationTemplate(item.type, language);
            return {
                ...item,
                localizedTitle: template.title,
                localizedMessage: templates[item.type]?.[language]?.message ?? item.message,
            };
        });
    }

    res.status(200).json({ success: true, data });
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

const getUnreadCountController = asyncWrapper(async (req, res) => {
    const unreadCount = await getUnreadCount({ userId: req.userData.userId });
    res.status(200).json({ success: true, data: { unreadCount } });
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
    getUnreadCountController,
    listNotificationsController,
    markAllNotificationsReadController,
    markNotificationReadController,
};
