const findActiveUser = (db, userId) => db.user.findFirst({
    where: { id: userId, status: "ACTIVE" },
    select: { id: true },
});

const findActiveUsers = (db, userIds) => db.user.findMany({
    where: { id: { in: userIds }, status: "ACTIVE" },
    select: { id: true },
});

const createNotificationRecord = (db, data) => db.userNotification.create({ data });

const createNotificationRecords = (db, data) => db.userNotification.createMany({
    data,
    skipDuplicates: true,
});

const findNotificationByDedupeKey = (db, userId, dedupeKey) =>
    db.userNotification.findFirst({
        where: { userId, eventKey: dedupeKey },
    });

const listUserNotifications = (db, where, { skip, take }) => db.userNotification.findMany({
    where: { ...where, deletedAt: null },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip,
    take,
});

const countUserNotifications = (db, where) =>
    db.userNotification.count({ where: { ...where, deletedAt: null } });

const markUserNotificationRead = (db, userId, notificationId, readAt) =>
    db.userNotification.updateMany({
        where: { id: notificationId, userId, deletedAt: null, readAt: null },
        data: { readAt },
    });

const markAllUserNotificationsRead = (db, userId, readAt) =>
    db.userNotification.updateMany({
        where: { userId, deletedAt: null, readAt: null },
        data: { readAt },
    });

const findUserNotification = (db, userId, notificationId) =>
    db.userNotification.findFirst({
        where: { id: notificationId, userId, deletedAt: null },
    });

const softDeleteUserNotification = (db, userId, notificationId, deletedAt) =>
    db.userNotification.updateMany({
        where: { id: notificationId, userId, deletedAt: null },
        data: { deletedAt },
    });

export {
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
};
