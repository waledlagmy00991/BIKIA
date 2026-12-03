import { createNotifications } from "./notification.service.js";

const writeNotifications = (tx, recipientIds, notification) => createNotifications({
    tx,
    userIds: recipientIds,
    type: notification.type,
    message: notification.message,
    data: notification.payload,
    resourceType: notification.resourceType,
    resourceId: notification.resourceId,
    dedupeKey: notification.dedupeKey ?? notification.eventKey ?? null,
});

const notifyUser = (tx, userId, notification) =>
    writeNotifications(tx, [userId], notification);

const findCompanyOwners = async (tx, companyId) => {
    const users = await tx.user.findMany({
        where: {
            companyId,
            status: "ACTIVE",
            roles: { some: { name: { in: ["OWNER", "ADMIN"] } } },
        },
        select: { id: true },
    });
    return users.map(({ id }) => id);
};

const notifyCompanyOwners = async (tx, companyId, notification) =>
    writeNotifications(tx, await findCompanyOwners(tx, companyId), notification);

const notifyCompanyMembers = notifyCompanyOwners;

const notifyListingStakeholders = async (tx, {
    listingId,
    companyId,
    ...notification
}) => {
    const [listing, owners] = await Promise.all([
        tx.listing.findUnique({
            where: { id: listingId },
            select: { createdById: true },
        }),
        findCompanyOwners(tx, companyId),
    ]);
    return writeNotifications(
        tx,
        [...owners, ...(listing?.createdById ? [listing.createdById] : [])],
        notification
    );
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

export {
    notifyCompanyMembers,
    notifyCompanyOwners,
    notifyListingStakeholders,
    notifyRoleUsers,
    notifyUser,
    writeNotifications,
};
