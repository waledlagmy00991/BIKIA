const writeNotifications = async (tx, recipientIds, notification) => {
    const userIds = [...new Set(recipientIds.filter(Boolean))];
    if (userIds.length === 0) {
        return 0;
    }

    const activeUsers = await tx.user.findMany({
        where: { id: { in: userIds }, status: "ACTIVE" },
        select: { id: true },
    });
    if (activeUsers.length === 0) {
        return 0;
    }

    const result = await tx.userNotification.createMany({
        data: activeUsers.map(({ id: userId }) => ({
            userId,
            eventKey: notification.eventKey,
            type: notification.type,
            message: notification.message,
            ...(notification.resourceType && { resourceType: notification.resourceType }),
            ...(notification.resourceId && { resourceId: String(notification.resourceId) }),
            ...(notification.payload && { payload: notification.payload }),
        })),
        skipDuplicates: true,
    });

    return result.count;
};

const notifyUser = (tx, userId, notification) =>
    writeNotifications(tx, [userId], notification);

const notifyCompanyMembers = async (tx, companyId, notification) => {
    const users = await tx.user.findMany({
        where: {
            companyId,
            status: "ACTIVE",
            roles: { some: { name: { in: ["BUYER", "SELLER", "ADMIN", "OWNER"] } } },
        },
        select: { id: true },
    });

    return writeNotifications(tx, users.map(({ id }) => id), notification);
};

const notifyRoleUsers = async (tx, roleNames, notification) => {
    const users = await tx.user.findMany({
        where: {
            status: "ACTIVE",
            roles: { some: { name: { in: roleNames } } },
        },
        select: { id: true },
    });

    return writeNotifications(tx, users.map(({ id }) => id), notification);
};

export { notifyCompanyMembers, notifyRoleUsers, notifyUser, writeNotifications };
