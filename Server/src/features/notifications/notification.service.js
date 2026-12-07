import { prisma } from "../../config/db.js";
import generateError from "../../utils/generate.error.js";
import { getNotificationTemplate } from "./notification.templates.js";

const parsePaginationValue = (value, fallback, maximum, field) => {
    if (value === undefined) {
        return fallback;
    }
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > maximum) {
        throw generateError(`${field} must be an integer between 1 and ${maximum}`, 400);
    }
    return parsed;
};

const EXCLUDED_TYPES = ["CHAT_MESSAGE_RECEIVED"];

const listNotifications = async ({ userId, page = 1, limit = 20, unread, lang = "en", db = prisma }) => {
    const safePage = parsePaginationValue(page, 1, Number.MAX_SAFE_INTEGER, "page");
    const safeLimit = parsePaginationValue(limit, 20, 100, "limit");
    const skip = (safePage - 1) * safeLimit;
    if (!Number.isSafeInteger(skip)) {
        throw generateError("page and limit exceed the supported pagination range", 400);
    }
    const where = {
        userId,
        deletedAt: null,
        type: { notIn: EXCLUDED_TYPES },
        ...(unread === true && { readAt: null }),
        ...(unread === false && { readAt: { not: null } }),
    };

    const [rows, total, unreadCount] = await Promise.all([
        db.userNotification.findMany({
            where,
            orderBy: { createdAt: "desc" },
            skip,
            take: safeLimit,
        }),
        db.userNotification.count({ where }),
        db.userNotification.count({ where: { userId, deletedAt: null, readAt: null, type: { notIn: EXCLUDED_TYPES } } }),
    ]);

    const items = rows.map((row) => {
        const localized = getNotificationTemplate(row.type, lang);
        return {
            ...row,
            localizedTitle: localized.title,
            localizedMessage: localized.message,
        };
    });

    return { items, page: safePage, limit: safeLimit, total, unreadCount };
};

const markNotificationRead = async ({ userId, notificationId, db = prisma }) => {
    const updated = await db.userNotification.updateMany({
        where: { id: notificationId, userId, deletedAt: null, readAt: null },
        data: { readAt: new Date() },
    });

    if (updated.count === 0) {
        const existing = await db.userNotification.findFirst({
            where: { id: notificationId, userId, deletedAt: null },
        });
        if (!existing) {
            throw generateError("Notification not found", 404);
        }
        return existing;
    }

    const notification = await db.userNotification.findFirst({
        where: { id: notificationId, userId, deletedAt: null },
    });
    if (!notification) {
        throw generateError("Notification not found", 404);
    }
    return notification;
};

const markAllNotificationsRead = async ({ userId, db = prisma }) => {
    const result = await db.userNotification.updateMany({
        where: { userId, deletedAt: null, readAt: null },
        data: { readAt: new Date() },
    });

    return { updatedCount: result.count };
};

const getUnreadCount = async ({ userId, db = prisma }) =>
    db.userNotification.count({
        where: { userId, deletedAt: null, readAt: null, type: { notIn: EXCLUDED_TYPES } },
    });

const deleteNotification = async ({ userId, notificationId, db = prisma }) => {
    const result = await db.userNotification.updateMany({
        where: { id: notificationId, userId, deletedAt: null },
        data: { deletedAt: new Date() },
    });
    if (result.count === 0) {
        const existing = await db.userNotification.findFirst({
            where: { id: notificationId, userId, deletedAt: null },
        });
        if (!existing) {
            throw generateError("Notification not found", 404);
        }
    }
    return { id: notificationId, deleted: true };
};

export {
    deleteNotification,
    getUnreadCount,
    listNotifications,
    markAllNotificationsRead,
    markNotificationRead,
};
