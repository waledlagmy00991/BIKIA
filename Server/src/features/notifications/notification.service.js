import { prisma } from "../../config/db.js";
import generateError from "../../utils/generate.error.js";
import { NOTIFICATION_TYPES } from "./notification.constants.js";
import {
    countUserNotifications,
    createNotificationRecord,
    createNotificationRecords,
    findActiveUser,
    findActiveUsers,
    findNotificationByDedupeKey,
    findUserNotification,
    listUserNotifications,
    markAllUserNotificationsRead,
    markUserNotificationRead,
    softDeleteUserNotification,
} from "./notification.repository.js";
import { getNotificationTemplate } from "./notification.templates.js";

const requireNotificationType = (type) => {
    if (!NOTIFICATION_TYPES.has(type)) {
        throw generateError("A valid notification type is required", 400);
    }
};

const requireDedupeKey = (dedupeKey) => {
    if (
        dedupeKey !== undefined &&
        dedupeKey !== null &&
        (typeof dedupeKey !== "string" || !dedupeKey.trim())
    ) {
        throw generateError("dedupeKey must be a non-empty string or null", 400);
    }
    return dedupeKey?.trim() || null;
};

const notificationRecordData = ({
    userId,
    type,
    message,
    data,
    payload,
    entityType,
    entityId,
    resourceType,
    resourceId,
    dedupeKey,
    eventKey,
}) => {
    requireNotificationType(type);
    const key = requireDedupeKey(dedupeKey === undefined ? eventKey : dedupeKey);
    const template = getNotificationTemplate(type);
    const structuredData = data === undefined ? payload : data;

    return {
        userId,
        eventKey: key,
        type,
        message: message || template.message.en,
        ...((entityType || resourceType) && {
            resourceType: entityType || resourceType,
        }),
        ...((entityId || resourceId) && {
            resourceId: String(entityId || resourceId),
        }),
        ...(structuredData !== undefined && { payload: structuredData }),
        ...(key && { dedupeKey: key }),
    };
};

const createNotification = async ({
    userId,
    type,
    tx,
    db = prisma,
    ...notification
}) => {
    const client = tx || db;
    const isActive = await findActiveUser(client, userId);
    if (!isActive) {
        throw generateError("Notification recipient not found", 404);
    }

    const data = notificationRecordData({ userId, type, ...notification });
    const dedupeKey = data.dedupeKey;
    delete data.dedupeKey;

    if (dedupeKey) {
        const existing = await findNotificationByDedupeKey(client, userId, dedupeKey);
        if (existing) {
            return { notification: existing, duplicate: true };
        }
    }

    try {
        const created = await createNotificationRecord(client, data);
        return { notification: created, duplicate: false };
    } catch (error) {
        if (error?.code !== "P2002" || !dedupeKey) {
            throw error;
        }
        const existing = await findNotificationByDedupeKey(client, userId, dedupeKey);
        if (!existing) {
            throw error;
        }
        return { notification: existing, duplicate: true };
    }
};

const createNotifications = async ({
    userIds,
    type,
    tx,
    db = prisma,
    ...notification
}) => {
    if (!Array.isArray(userIds)) {
        throw generateError("userIds must be an array", 400);
    }
    requireNotificationType(type);
    if (userIds.some((id) => typeof id !== "string" || !id.trim())) {
        throw generateError("userIds must contain valid user IDs", 400);
    }
    const recipientIds = [...new Set(userIds)];
    if (recipientIds.length === 0) {
        return { count: 0 };
    }

    const client = tx || db;
    const activeUsers = await findActiveUsers(client, recipientIds);
    if (activeUsers.length === 0) {
        return { count: 0 };
    }

    const uniqueNotification = notificationRecordData({
        userId: activeUsers[0].id,
        type,
        ...notification,
    });
    const dedupeKey = uniqueNotification.dedupeKey;
    delete uniqueNotification.dedupeKey;

    const data = activeUsers.map(({ id }) => ({
        ...uniqueNotification,
        userId: id,
        eventKey: dedupeKey,
    }));

    return createNotificationRecords(client, data);
};

const parsePaginationValue = (value, fallback, maximum, field) => {
    if (value === undefined) {
        return fallback;
    }
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
        throw generateError(`${field} must be an integer between 1 and ${maximum}`, 400);
    }
    return parsed;
};

const presentNotification = (notification) => ({
    ...notification,
    dedupeKey: notification.eventKey ?? null,
    entityType: notification.resourceType,
    entityId: notification.resourceId,
    data: notification.payload,
    template: getNotificationTemplate(notification.type),
});

const listNotifications = async ({
    userId,
    page = 1,
    limit = 20,
    unread,
    unreadOnly,
    db = prisma,
}) => {
    const safePage = parsePaginationValue(page, 1, Number.MAX_SAFE_INTEGER, "page");
    const safeLimit = parsePaginationValue(limit, 20, 100, "limit");
    const skip = (safePage - 1) * safeLimit;
    if (!Number.isSafeInteger(skip)) {
        throw generateError("page and limit exceed the supported pagination range", 400);
    }

    const unreadFilter = unreadOnly === undefined ? unread : unreadOnly;
    const where = {
        userId,
        ...(unreadFilter === true && { readAt: null }),
        ...(unreadFilter === false && { readAt: { not: null } }),
    };
    const [notifications, total, unreadCount] = await Promise.all([
        listUserNotifications(db, where, { skip, take: safeLimit }),
        countUserNotifications(db, where),
        countUserNotifications(db, { userId, readAt: null }),
    ]);

    return {
        notifications: notifications.map(presentNotification),
        items: notifications.map(presentNotification),
        pagination: {
            page: safePage,
            limit: safeLimit,
            total,
            totalPages: Math.ceil(total / safeLimit),
        },
        page: safePage,
        limit: safeLimit,
        total,
        unreadCount,
    };
};

const getUnreadCount = ({ userId, db = prisma }) =>
    countUserNotifications(db, { userId, readAt: null });

const markNotificationRead = async ({ userId, notificationId, db = prisma }) => {
    const updated = await markUserNotificationRead(db, userId, notificationId, new Date());
    const notification = await findUserNotification(db, userId, notificationId);
    if (!notification) {
        throw generateError("Notification not found", 404);
    }
    return { ...presentNotification(notification), updated: updated.count > 0 };
};

const markAllNotificationsRead = async ({ userId, db = prisma }) => {
    const result = await markAllUserNotificationsRead(db, userId, new Date());
    return { updatedCount: result.count };
};

const deleteNotification = async ({ userId, notificationId, db = prisma }) => {
    const result = await softDeleteUserNotification(db, userId, notificationId, new Date());
    if (result.count !== 1) {
        throw generateError("Notification not found", 404);
    }
    return { deleted: true };
};

const create = createNotification;
const createMany = createNotifications;
const getUserNotifications = listNotifications;

export {
    create,
    createMany,
    createNotification,
    createNotifications,
    deleteNotification,
    getUnreadCount,
    getUserNotifications,
    listNotifications,
    markAllNotificationsRead,
    markNotificationRead,
};
