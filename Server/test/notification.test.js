import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";

import notificationRoutes from "../src/features/notifications/notification.routes.js";
import {
    deleteNotification,
    getUnreadCount,
    listNotifications,
    markAllNotificationsRead,
    markNotificationRead,
} from "../src/features/notifications/notification.service.js";
import {
    notifyUser,
    writeNotifications,
} from "../src/features/notifications/user.notification.service.js";
import {
    deleteAdminNotification,
    listAdminNotifications,
    markAllAdminNotificationsRead,
} from "../src/features/admin/site.admin.service.js";
import { prisma } from "../src/config/db.js";

const USER_A = "00000000-0000-4000-8000-000000000101";
const USER_B = "00000000-0000-4000-8000-000000000102";
const USER_C = "00000000-0000-4000-8000-000000000103";
const SECRET = "notification-test-secret";

const makeNotificationDb = () => {
    const notifications = [];
    const tx = {
        user: {
            async findMany({ where }) {
                const ids = where?.id?.in;
                const users = [
                    { id: USER_A, status: "ACTIVE" },
                    { id: USER_B, status: "ACTIVE" },
                    { id: USER_C, status: "INACTIVE" },
                ];
                return users
                    .filter((user) => user.status === "ACTIVE")
                    .filter((user) => !ids || ids.includes(user.id))
                    .map(({ id }) => ({ id }));
            },
        },
        userNotification: {
            async createMany({ data, skipDuplicates }) {
                let count = 0;
                for (const item of data) {
                    const key = `${item.userId}:${item.eventKey}`;
                    if (skipDuplicates && notifications.some((n) => `${n.userId}:${n.eventKey}` === key)) {
                        continue;
                    }
                    notifications.push({
                        id: `00000000-0000-4000-8000-${String(notifications.length + 1).padStart(12, "0")}`,
                        ...item,
                        readAt: null,
                        deletedAt: null,
                        createdAt: new Date(Date.now() - notifications.length * 1000),
                    });
                    count++;
                }
                return { count };
            },
            async findMany({ where, skip = 0, take = 20, orderBy }) {
                let rows = notifications.filter((n) =>
                    n.userId === where.userId &&
                    n.deletedAt === null &&
                    (where.readAt?.not ? n.readAt !== null : where.readAt?.not !== undefined || n.readAt === null)
                );
                if (where.readAt === null) {
                    rows = notifications.filter((n) => n.userId === where.userId && n.deletedAt === null && n.readAt === null);
                }
                if (orderBy?.createdAt === "desc") {
                    rows.sort((a, b) => b.createdAt - a.createdAt);
                }
                return rows.slice(skip, skip + take);
            },
            async count({ where }) {
                return notifications.filter((n) =>
                    n.userId === where.userId &&
                    (where.deletedAt === undefined || n.deletedAt === where.deletedAt) &&
                    (where.readAt === undefined ||
                        (where.readAt === null ? n.readAt === null : n.readAt !== null))
                ).length;
            },
            async updateMany({ where, data }) {
                let count = 0;
                for (const n of notifications) {
                    if (
                        n.userId === where.userId &&
                        (where.id === undefined || n.id === where.id) &&
                        (where.deletedAt === undefined || n.deletedAt === where.deletedAt) &&
                        (where.readAt === undefined || n.readAt === where.readAt)
                    ) {
                        Object.assign(n, data);
                        count++;
                    }
                }
                return { count };
            },
            async findFirst({ where }) {
                return notifications.find((n) =>
                    n.userId === where.userId &&
                    (where.id === undefined || n.id === where.id) &&
                    n.deletedAt === null
                ) ?? null;
            },
        },
    };
    return { tx, notifications };
};

test("notification service creates unique active-recipient notifications transactionally", async () => {
    const { tx, notifications } = makeNotificationDb();

    const created = await writeNotifications(tx, [USER_A, USER_A, USER_B, USER_C], {
        eventKey: "auction-started:auction-1",
        type: "AUCTION_STARTED",
        message: "Auction started",
        resourceType: "Auction",
        resourceId: "auction-1",
    });

    assert.equal(created, 2);
    assert.equal(notifications.length, 2);
    assert.equal(await writeNotifications(tx, [USER_A, USER_B], {
        eventKey: "auction-started:auction-1",
        type: "AUCTION_STARTED",
        message: "Auction started",
    }), 0);
    assert.equal(await notifyUser(tx, "", {
        eventKey: "empty-recipient",
        type: "AUCTION_SCHEDULED",
        message: "No recipient",
    }), 0);
});

test("notification CRUD supports pagination, unread filtering, soft delete, and ownership", async () => {
    const { tx, notifications } = makeNotificationDb();
    await writeNotifications(tx, [USER_A], {
        eventKey: "event-1",
        type: "AUCTION_SCHEDULED",
        message: "One",
    });
    await writeNotifications(tx, [USER_A], {
        eventKey: "event-2",
        type: "AUCTION_STARTED",
        message: "Two",
    });
    await markNotificationRead({ userId: USER_A, notificationId: notifications[0].id, db: tx });

    const unread = await listNotifications({ userId: USER_A, unread: true, page: 1, limit: 20, db: tx });
    assert.equal(unread.total, 1);
    assert.equal(unread.unreadCount, 1);
    assert.equal(await getUnreadCount({ userId: USER_A, db: tx }), 1);

    const marked = await markAllNotificationsRead({ userId: USER_A, db: tx });
    assert.equal(marked.updatedCount, 1);
    assert.equal(await getUnreadCount({ userId: USER_A, db: tx }), 0);

    await deleteNotification({ userId: USER_A, notificationId: notifications[0].id, db: tx });
    const remaining = await listNotifications({ userId: USER_A, page: 1, limit: 20, db: tx });
    assert.equal(remaining.total, 1);

    await assert.rejects(
        markNotificationRead({ userId: USER_B, notificationId: notifications[0].id, db: tx }),
        { status: 404 }
    );
    await assert.rejects(
        deleteNotification({ userId: USER_B, notificationId: notifications[0].id, db: tx }),
        { status: 404 }
    );
});

test("admin notifications filter deleted rows, count unread per owner, and support read-all and soft delete", async () => {
    const rows = [
        { id: "admin-unread", userId: USER_A, readAt: null, deletedAt: null, createdAt: new Date("2026-01-03T00:00:00Z") },
        { id: "admin-read", userId: USER_A, readAt: new Date("2026-01-02T00:00:00Z"), deletedAt: null, createdAt: new Date("2026-01-02T00:00:00Z") },
        { id: "admin-deleted", userId: USER_A, readAt: null, deletedAt: new Date("2026-01-01T00:00:00Z"), createdAt: new Date("2026-01-01T00:00:00Z") },
        { id: "other-user", userId: USER_B, readAt: null, deletedAt: null, createdAt: new Date("2026-01-04T00:00:00Z") },
    ];
    const matches = (row, where) =>
        Object.entries(where).every(([key, condition]) => {
            if (key === "readAt" && condition && typeof condition === "object") {
                if (condition.not === null) return row.readAt !== null;
                return row.readAt === null;
            }
            return row[key] === condition;
        });
    const db = {
        adminNotification: {
            async findMany({ where, skip, take }) {
                return rows.filter((row) => matches(row, where))
                    .sort((a, b) => b.createdAt - a.createdAt)
                    .slice(skip, skip + take);
            },
            async count({ where }) {
                return rows.filter((row) => matches(row, where)).length;
            },
            async updateMany({ where, data }) {
                const matching = rows.filter((row) => matches(row, where));
                matching.forEach((row) => Object.assign(row, data));
                return { count: matching.length };
            },
<<<<<<< HEAD
=======
            async findFirst({ where }) {
                return rows.find((row) => matches(row, where)) ?? null;
            },
>>>>>>> 3239244a17a53bcb832b5ed98578f6238d67bc30
        },
    };

    const listed = await listAdminNotifications({
        userId: USER_A,
        page: 1,
        limit: 20,
        db,
    });
    assert.deepEqual(listed.items.map(({ id }) => id), ["admin-unread", "admin-read"]);
    assert.equal(listed.unreadCount, 1);
    assert.equal(listed.totalCount, 2);
    assert.equal(listed.readCount, 1);

    const updated = await markAllAdminNotificationsRead({ userId: USER_A, db });
    assert.equal(updated.updatedCount, 1);
    assert.equal(rows.find(({ id }) => id === "admin-unread").readAt instanceof Date, true);
    assert.equal(rows.find(({ id }) => id === "other-user").readAt, null);

    const removed = await deleteAdminNotification({
        userId: USER_A,
        notificationId: "admin-read",
        db,
    });
    assert.deepEqual(removed, { id: "admin-read", deleted: true });
    const afterDelete = await listAdminNotifications({
        userId: USER_A,
        page: 1,
        limit: 20,
        db,
    });
    assert.equal(afterDelete.totalCount, 1);
    await assert.rejects(
        deleteAdminNotification({ userId: USER_B, notificationId: "admin-read", db }),
        { status: 404 },
    );
});

test("notification service rejects invalid pagination and UUID API requests enforce authentication", async () => {
    await assert.rejects(
        listNotifications({ userId: USER_A, page: 0, db: makeNotificationDb().tx }),
        { status: 400 }
    );

    process.env.ACCESS_TOKEN_SECRET_KEY = SECRET;
    const app = express();
    app.use(express.json());
    app.use("/api/notifications", notificationRoutes);
    app.use((err, req, res, next) => {
        res.status(err.status || 500).json({ success: false, message: err.message });
    });

    const original = { ...prisma.userNotification };
    const originalUserFindUnique = prisma.user.findUnique;
    const notificationDb = makeNotificationDb();
    prisma.userNotification = notificationDb.tx.userNotification;
    prisma.user.findUnique = async ({ where }) => ({
        id: where.id,
        companyId: "00000000-0000-4000-8000-000000000999",
        status: "ACTIVE",
        roles: [{ name: "OWNER" }],
    });

    const server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
        assert.equal((await fetch(`${base}/api/notifications`)).status, 401);
        const token = jwt.sign({ userId: USER_A, companyId: "company-a", roles: [] }, SECRET);
        await writeNotifications(notificationDb.tx, [USER_A], {
            eventKey: "localized-outbid",
            type: "AUCTION_OUTBID",
            message: "Stored English message",
        });
        await writeNotifications(notificationDb.tx, [USER_A], {
            eventKey: "legacy-notification",
            type: "LEGACY_NOTIFICATION",
            message: "Stored legacy message",
        });
        const defaultLanguage = await fetch(`${base}/api/notifications`, {
            headers: { Authorization: `Bearer ${token}` },
        });
        const defaultBody = await defaultLanguage.json();
        assert.equal(defaultBody.data.items[0].message, "Stored English message");
        assert.equal("localizedTitle" in defaultBody.data.items[0], false);

        const localized = await fetch(`${base}/api/notifications?lang=ar`, {
            headers: { Authorization: `Bearer ${token}` },
        });
        const localizedBody = await localized.json();
        const outbid = localizedBody.data.items.find((item) => item.type === "AUCTION_OUTBID");
        const legacy = localizedBody.data.items.find((item) => item.type === "LEGACY_NOTIFICATION");
        assert.equal(outbid.localizedTitle, "تم تجاوز مزايدتك");
        assert.equal(outbid.localizedMessage, "قدم مستخدم آخر مزايدة أعلى على المزاد.");
        assert.equal(outbid.message, "Stored English message");
        assert.equal(legacy.localizedTitle, "إشعار");
        assert.equal(legacy.localizedMessage, "Stored legacy message");

        const invalidLanguage = await fetch(`${base}/api/notifications?lang=fr`, {
            headers: { Authorization: `Bearer ${token}` },
        });
        assert.equal(invalidLanguage.status, 400);
        const paged = await fetch(`${base}/api/notifications?page=0`, {
            headers: { Authorization: `Bearer ${token}` },
        });
        assert.equal(paged.status, 400);
        const unread = await fetch(`${base}/api/notifications/unread-count`, {
            headers: { Authorization: `Bearer ${token}` },
        });
        assert.equal(unread.status, 200);

        const invalidRead = await fetch(`${base}/api/notifications/not-a-uuid/read`, {
            method: "PATCH",
            headers: { Authorization: `Bearer ${token}` },
        });
        assert.equal(invalidRead.status, 400);
    } finally {
        await new Promise((resolve) => server.close(resolve));
        Object.assign(prisma.userNotification, original);
        prisma.user.findUnique = originalUserFindUnique;
    }
});
