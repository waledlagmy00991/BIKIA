import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import app from "../src/app.js";
import {
    createNotification,
    createNotifications,
    deleteNotification,
    getUnreadCount,
    listNotifications,
    markAllNotificationsRead,
    markNotificationRead,
} from "../src/features/notifications/notification.service.js";
import {
    notifyCompanyOwners,
} from "../src/features/notifications/user.notification.service.js";

const makeNotificationDb = () => {
    const state = {
        users: [
            { id: "owner", status: "ACTIVE", companyId: "company", roles: ["OWNER"] },
            { id: "admin", status: "ACTIVE", companyId: "company", roles: ["ADMIN"] },
            { id: "buyer", status: "ACTIVE", companyId: "company", roles: ["BUYER"] },
            { id: "inactive", status: "INACTIVE", companyId: "company", roles: ["OWNER"] },
        ],
        notifications: [],
        nextId: 1,
    };

    const matches = (notification, where) => {
        if (where.id && notification.id !== where.id) return false;
        if (where.userId && notification.userId !== where.userId) return false;
        if (where.eventKey && notification.eventKey !== where.eventKey) return false;
        if (where.deletedAt === null && notification.deletedAt !== null) return false;
        if (where.readAt === null && notification.readAt !== null) return false;
        if (
            where.readAt &&
            typeof where.readAt === "object" &&
            "not" in where.readAt &&
            notification.readAt === null
        ) return false;
        return true;
    };

    const db = {
        user: {
            async findFirst({ where }) {
                return state.users.find((user) =>
                    user.id === where.id && user.status === where.status
                ) ?? null;
            },
            async findMany({ where }) {
                return state.users.filter((user) => {
                    if (where.status && user.status !== where.status) return false;
                    if (where.id?.in && !where.id.in.includes(user.id)) return false;
                    if (where.companyId && user.companyId !== where.companyId) return false;
                    if (where.roles?.some?.name?.in &&
                        !where.roles.some.name.in.some((role) => user.roles.includes(role))) {
                        return false;
                    }
                    return true;
                }).map(({ id }) => ({ id }));
            },
        },
        userNotification: {
            async create({ data }) {
                if (data.eventKey && state.notifications.some((item) =>
                    item.userId === data.userId && item.eventKey === data.eventKey
                )) {
                    const error = new Error("Unique constraint");
                    error.code = "P2002";
                    throw error;
                }
                const notification = {
                    id: `notification-${state.nextId++}`,
                    readAt: null,
                    deletedAt: null,
                    createdAt: new Date(state.nextId * 1000),
                    ...data,
                };
                state.notifications.push(notification);
                return notification;
            },
            async createMany({ data }) {
                let count = 0;
                for (const item of data) {
                    if (item.eventKey && state.notifications.some((notification) =>
                        notification.userId === item.userId &&
                        notification.eventKey === item.eventKey
                    )) continue;
                    state.notifications.push({
                        id: `notification-${state.nextId++}`,
                        readAt: null,
                        deletedAt: null,
                        createdAt: new Date(state.nextId * 1000),
                        ...item,
                    });
                    count += 1;
                }
                return { count };
            },
            async findFirst({ where }) {
                return state.notifications.find((item) => matches(item, where)) ?? null;
            },
            async findMany({ where, skip, take }) {
                return state.notifications
                    .filter((item) => matches(item, where))
                    .sort((a, b) => b.createdAt - a.createdAt)
                    .slice(skip, skip + take);
            },
            async count({ where }) {
                return state.notifications.filter((item) => matches(item, where)).length;
            },
            async updateMany({ where, data }) {
                const found = state.notifications.filter((item) => matches(item, where));
                for (const item of found) Object.assign(item, data);
                return { count: found.length };
            },
        },
    };

    return { db, state };
};

test("create stores structured data and returns the original record on a duplicate dedupe key", async () => {
    const { db, state } = makeNotificationDb();
    const args = {
        userId: "owner",
        type: "AUCTION_OUTBID",
        data: { auctionId: "auction-1" },
        dedupeKey: "auction:auction-1:bid:bid-2",
        db,
    };

    const first = await createNotification(args);
    const duplicate = await createNotification(args);

    assert.equal(first.duplicate, false);
    assert.equal(duplicate.duplicate, true);
    assert.equal(state.notifications.length, 1);
    assert.deepEqual(first.notification.payload, { auctionId: "auction-1" });
});

test("legacy notification types remain accepted for existing feed events", async () => {
    const { db, state } = makeNotificationDb();
    for (const type of ["DEPOSIT_FORFEITED", "ORDER_DISPUTED", "ORDER_SHIPPED"]) {
        await createNotification({ userId: "owner", type, db });
    }

    assert.deepEqual(
        state.notifications.map(({ type }) => type),
        ["DEPOSIT_FORFEITED", "ORDER_DISPUTED", "ORDER_SHIPPED"]
    );
});

test("createMany deduplicates recipients and excludes inactive users", async () => {
    const { db, state } = makeNotificationDb();
    const first = await createNotifications({
        userIds: ["owner", "owner", "inactive", "admin"],
        type: "LISTING_PUBLISHED",
        dedupeKey: "listing:listing-1:published",
        db,
    });
    const repeat = await createNotifications({
        userIds: ["owner", "admin"],
        type: "LISTING_PUBLISHED",
        dedupeKey: "listing:listing-1:published",
        db,
    });
    const empty = await createNotifications({ userIds: [], type: "LISTING_PUBLISHED", db });

    assert.equal(first.count, 2);
    assert.equal(repeat.count, 0);
    assert.equal(empty.count, 0);
    assert.deepEqual(new Set(state.notifications.map((item) => item.userId)), new Set(["owner", "admin"]));
});

test("company notifications target active owners and admins only", async () => {
    const { db, state } = makeNotificationDb();
    await notifyCompanyOwners(db, "company", {
        eventKey: "company:event:1",
        type: "COMPANY_MEMBER_ADDED",
        message: "Membership changed.",
    });

    assert.deepEqual(
        new Set(state.notifications.map((item) => item.userId)),
        new Set(["owner", "admin"])
    );
});

test("list filters unread and soft-deleted notifications and returns pagination metadata", async () => {
    const { db, state } = makeNotificationDb();
    await createNotifications({
        userIds: ["owner"],
        type: "AUCTION_STARTED",
        dedupeKey: "auction:1:started",
        db,
    });
    await createNotifications({
        userIds: ["owner"],
        type: "AUCTION_OUTBID",
        dedupeKey: "auction:1:outbid",
        db,
    });
    state.notifications[1].readAt = new Date();
    state.notifications[0].deletedAt = new Date();

    const data = await listNotifications({ userId: "owner", unreadOnly: true, db });

    assert.equal(data.notifications.length, 0);
    assert.equal(data.pagination.total, 0);
    assert.equal(data.unreadCount, 0);
    assert.equal(await getUnreadCount({ userId: "owner", db }), 0);
});

test("read and delete operations are scoped to the authenticated user", async () => {
    const { db, state } = makeNotificationDb();
    await createNotification({
        userId: "owner",
        type: "WALLET_CREDITED",
        dedupeKey: "wallet:transaction:1",
        db,
    });
    const id = state.notifications[0].id;

    await assert.rejects(
        markNotificationRead({ userId: "buyer", notificationId: id, db }),
        { status: 404 }
    );
    await assert.rejects(
        deleteNotification({ userId: "buyer", notificationId: id, db }),
        { status: 404 }
    );

    const read = await markNotificationRead({ userId: "owner", notificationId: id, db });
    assert.equal(read.updated, true);
    assert.ok(read.readAt);
    assert.deepEqual(await deleteNotification({ userId: "owner", notificationId: id, db }), { deleted: true });
    assert.equal(await getUnreadCount({ userId: "owner", db }), 0);
    assert.equal((await listNotifications({ userId: "owner", db })).notifications.length, 0);
});

test("mark all read excludes soft-deleted records and rejects invalid notifications", async () => {
    const { db, state } = makeNotificationDb();
    await createNotifications({
        userIds: ["owner"],
        type: "AUCTION_STARTED",
        db,
    });
    await createNotifications({
        userIds: ["owner"],
        type: "AUCTION_ENDED",
        db,
    });
    state.notifications[0].deletedAt = new Date();

    const result = await markAllNotificationsRead({ userId: "owner", db });
    assert.equal(result.updatedCount, 1);
    assert.equal(state.notifications[0].readAt, null);
    assert.ok(state.notifications[1].readAt);

    await assert.rejects(
        createNotification({ userId: "owner", type: "NOT_A_NOTIFICATION", db }),
        { status: 400 }
    );
    await assert.rejects(
        createNotifications({ userIds: ["owner", null], type: "AUCTION_STARTED", db }),
        { status: 400 }
    );
});

test("notification route aliases require an access token", async () => {
    const server = createServer(app);
    server.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const address = server.address();

    try {
        for (const path of ["/api/notifications", "/api/v1/notifications"]) {
            const response = await fetch(`http://127.0.0.1:${address.port}${path}`, {
                headers: { connection: "close" },
            });
            assert.equal(response.status, 401);
        }
    } finally {
        await new Promise((resolve, reject) => {
            server.close((error) => error ? reject(error) : resolve());
        });
    }
});
