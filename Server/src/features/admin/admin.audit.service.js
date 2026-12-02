const writeAdminAudit = (tx, {
    actorId,
    action,
    resourceType,
    resourceId,
    reason,
    details,
}) => tx.adminAuditLog.create({
    data: {
        actorId,
        action,
        resourceType,
        ...(resourceId && { resourceId: String(resourceId) }),
        ...(reason && { reason }),
        ...(details && { details }),
    },
});

const notifySiteAdmins = async (tx, {
    eventKey,
    type,
    message,
    resourceType,
    resourceId,
    payload,
}) => {
    const admins = await tx.user.findMany({
        where: {
            status: "ACTIVE",
            roles: { some: { name: "SITE_ADMIN" } },
        },
        select: { id: true },
    });

    if (admins.length === 0) {
        return 0;
    }

    const result = await tx.adminNotification.createMany({
        data: admins.map(({ id }) => ({
            userId: id,
            eventKey,
            type,
            message,
            resourceType,
            resourceId: String(resourceId),
            ...(payload && { payload }),
        })),
        skipDuplicates: true,
    });

    return result.count;
};

export { notifySiteAdmins, writeAdminAudit };
