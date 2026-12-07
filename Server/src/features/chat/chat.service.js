import { prisma } from "../../config/db.js";
import generateError from "../../utils/generate.error.js";
import { assertMessageAllowed } from "./chat.moderation.js";
import { emitChatActivity, emitChatClosed, emitChatMessage, emitChatRead } from "../../socket/io.registry.js";

const CHAT_ROLES = new Set(["BUYER", "SELLER", "ADMIN", "OWNER"]);
const MESSAGE_LIMIT = 100;
const CONVERSATION_LIMIT = 50;
const CLOSED_ORDER_STATUSES = new Set(["COMPLETED", "REFUNDED", "CANCELLED"]);

const requireChatMember = async (db, userId) => {
    const user = await db.user.findUnique({
        where: { id: userId },
        select: {
            id: true,
            name: true,
            status: true,
            companyId: true,
            roles: { select: { name: true } },
            company: { select: { id: true, name: true, isPlatformAccount: true } },
        },
    });

    if (
        !user ||
        user.status !== "ACTIVE" ||
        !user.companyId ||
        user.company?.id !== user.companyId ||
        user.company.isPlatformAccount ||
        !user.roles.some((role) => CHAT_ROLES.has(role.name))
    ) {
        throw generateError("An active member of this company is required", 403);
    }

    return user;
};

const orderInclude = {
    listing: {
        select: {
            id: true,
            title: true,
            unit: true,
            shippingResponsibility: true,
            createdById: true,
            managerId: true,
            media: { select: { url: true }, orderBy: { displayOrder: "asc" }, take: 1 },
        },
    },
    buyerCompany: { select: { id: true, name: true } },
    sellerCompany: { select: { id: true, name: true } },
};

const loadOrderForChat = async (db, orderId) => {
    const order = await db.order.findUnique({
        where: { id: orderId },
        include: orderInclude,
    });

    if (!order) {
        throw generateError("Order not found", 404);
    }

    return order;
};

const sellerParticipantIds = (order) =>
    [order.listing?.createdById, order.listing?.managerId].filter(Boolean);

const requireOrderParticipant = (order, user) => {
    const isBuyer = order.buyerUserId === user.id && order.buyerCompanyId === user.companyId;
    const isSeller =
        order.sellerCompanyId === user.companyId &&
        sellerParticipantIds(order).includes(user.id);
    if (!isBuyer && !isSeller) {
        throw generateError("Order not found", 404);
    }
};

const chatAvailability = (order) => {
    if (!order.paidAt) {
        return { isOpen: false, closedReason: "PAYMENT_PENDING" };
    }
    if (order.listing?.shippingResponsibility === "PLATFORM") {
        return { isOpen: false, closedReason: "PLATFORM_SHIPPING" };
    }
    if (CLOSED_ORDER_STATUSES.has(order.status)) {
        return { isOpen: false, closedReason: "ORDER_FINALIZED" };
    }
    if (order.shippingStatus === "DELIVERED") {
        return { isOpen: false, closedReason: "SHIPPING_COMPLETED" };
    }
    if (order.shippingStatus !== "SHIPPED") {
        return { isOpen: false, closedReason: "WAITING_SHIPMENT" };
    }
    return { isOpen: true, closedReason: null };
};

const serializeConversation = (order, user, conversation) => {
    const isBuyer = order.buyerUserId === user.id;
    const counterparty = isBuyer ? order.sellerCompany : order.buyerCompany;

    return {
        id: conversation?.id ?? null,
        orderId: order.id,
        orderStatus: order.status,
        shippingStatus: order.shippingStatus,
        listing: {
            id: order.listing?.id ?? null,
            title: order.listing?.title ?? "",
            unit: order.listing?.unit ?? "",
            image: order.listing?.media?.[0]?.url ?? null,
        },
        counterpartyCompany: counterparty?.name ?? "",
        role: isBuyer ? "BUYER" : "SELLER",
        ...chatAvailability(order),
        closedAt: conversation?.closedAt ?? null,
        createdAt: conversation?.createdAt ?? order.createdAt,
        updatedAt: conversation?.updatedAt ?? order.createdAt,
    };
};

const serializeMessage = (message, userId) => ({
    id: message.id,
    body: message.body,
    senderId: message.senderId,
    mine: message.senderId === userId,
    sender: message.sender
        ? {
            id: message.sender.id,
            name: message.sender.name,
            avatarUrl: message.sender.avatarUrl ?? null,
        }
        : null,
    createdAt: message.createdAt,
});

const ensureConversation = async (db, order) => {
    const existing = await db.conversation.findUnique({ where: { orderId: order.id } });
    if (existing) {
        return existing;
    }

    return db.conversation.create({
        data: {
            orderId: order.id,
            buyerCompanyId: order.buyerCompanyId,
            sellerCompanyId: order.sellerCompanyId,
        },
    });
};

const closeConversationIfNeeded = async (db, conversation, order) => {
    if (chatAvailability(order).isOpen || conversation.closedAt) {
        return conversation;
    }

    return db.conversation.update({
        where: { id: conversation.id },
        data: { closedAt: new Date() },
    });
};

const purgeConversationForOrder = async (db, orderId) => {
    const conversation = await db.conversation.findUnique({
        where: { orderId },
        select: { id: true },
    });
    if (!conversation) return;
    await db.chatMessage.deleteMany({ where: { conversationId: conversation.id } });
    await db.conversation.delete({ where: { id: conversation.id } });

    const order = await db.order.findUnique({
        where: { id: orderId },
        select: {
            buyerUserId: true,
            listing: { select: { createdById: true, managerId: true } },
        },
    });
    if (order) {
        emitChatClosed(orderId);
        emitChatActivity(
            [order.buyerUserId, order.listing?.createdById, order.listing?.managerId],
            orderId,
        );
    }
};

const listConversations = async ({ userId, db = prisma }) => {
    const user = await requireChatMember(db, userId);

    const orders = await db.order.findMany({
        where: {
            OR: [
                { buyerUserId: user.id },
                {
                    sellerCompanyId: user.companyId,
                    listing: {
                        OR: [{ createdById: user.id }, { managerId: user.id }],
                    },
                },
            ],
            listing: { shippingResponsibility: { not: "PLATFORM" } },
        },
        include: {
            ...orderInclude,
            conversation: {
                include: {
                    messages: {
                        orderBy: { createdAt: "desc" },
                        take: 1,
                        include: { sender: { select: { id: true, name: true, avatarUrl: true } } },
                    },
                },
            },
        },
        orderBy: { createdAt: "desc" },
        take: CONVERSATION_LIMIT,
    });

    const items = orders
        .filter((order) => order.shippingStatus === "SHIPPED")
        .map((order) => {
            const lastMessage = order.conversation?.messages?.[0] ?? null;
            const isBuyer = order.buyerUserId === user.id;
            const lastReadAt = isBuyer
                ? order.conversation?.buyerLastReadAt
                : order.conversation?.sellerLastReadAt;
            const peerLastReadAt = isBuyer
                ? order.conversation?.sellerLastReadAt
                : order.conversation?.buyerLastReadAt;
            const peerReadMs = peerLastReadAt ? new Date(peerLastReadAt).getTime() : 0;

            return {
                conversationId: order.conversation?.id ?? null,
                lastReadMs: lastReadAt ? new Date(lastReadAt).getTime() : 0,
                payload: {
                    ...serializeConversation(order, user, order.conversation),
                    lastMessage: lastMessage
                        ? {
                            id: lastMessage.id,
                            body: lastMessage.body,
                            senderId: lastMessage.senderId,
                            mine: lastMessage.senderId === user.id,
                            read: lastMessage.senderId !== user.id
                                ? true
                                : peerReadMs > 0 && new Date(lastMessage.createdAt).getTime() <= peerReadMs,
                            sender: lastMessage.sender
                                ? {
                                    id: lastMessage.sender.id,
                                    name: lastMessage.sender.name,
                                    avatarUrl: lastMessage.sender.avatarUrl ?? null,
                                }
                                : null,
                            createdAt: lastMessage.createdAt,
                        }
                        : null,
                },
            };
        })
        .sort((a, b) => {
            const aTime = Date.parse(a.payload.lastMessage?.createdAt ?? a.payload.updatedAt ?? a.payload.createdAt ?? 0);
            const bTime = Date.parse(b.payload.lastMessage?.createdAt ?? b.payload.updatedAt ?? b.payload.createdAt ?? 0);
            return bTime - aTime;
        });

    const conversationIds = items
        .map((item) => item.conversationId)
        .filter(Boolean);
    const readByConversation = new Map(items.map((item) => [item.conversationId, item.lastReadMs]));
    const unreadCounts = new Map(conversationIds.map((id) => [id, 0]));

    if (conversationIds.length) {
        const earliestRead = Math.min(...items.map((item) => item.lastReadMs || 0));
        const unreadMessages = await db.chatMessage.findMany({
            where: {
                conversationId: { in: conversationIds },
                senderId: { not: user.id },
                createdAt: { gt: new Date(earliestRead) },
            },
            select: { conversationId: true, createdAt: true },
        });
        for (const message of unreadMessages) {
            const readMs = readByConversation.get(message.conversationId) ?? 0;
            if (new Date(message.createdAt).getTime() > readMs) {
                unreadCounts.set(message.conversationId, (unreadCounts.get(message.conversationId) ?? 0) + 1);
            }
        }
    }

    return items.map((item) => ({
        ...item.payload,
        unreadCount: unreadCounts.get(item.conversationId) ?? 0,
    }));
};

const getConversation = async ({ orderId, userId, db = prisma }) => {
    const user = await requireChatMember(db, userId);
    const order = await loadOrderForChat(db, orderId);
    requireOrderParticipant(order, user);

    const availability = chatAvailability(order);
    const conversation = availability.isOpen
        ? await ensureConversation(db, order)
        : await db.conversation.findUnique({ where: { orderId: order.id } });

    const stored = conversation ? await closeConversationIfNeeded(db, conversation, order) : null;
    const isBuyer = order.buyerUserId === user.id;
    const peerLastReadAt = stored
        ? (isBuyer ? stored.sellerLastReadAt : stored.buyerLastReadAt)
        : null;
    if (stored) {
        const readField = isBuyer ? "buyerLastReadAt" : "sellerLastReadAt";
        const readAt = new Date();
        await db.conversation.update({
            where: { id: stored.id },
            data: { [readField]: readAt },
        });
        emitChatRead({ orderId: order.id, readAt, readerId: user.id });
        emitChatActivity(
            [order.buyerUserId, ...sellerParticipantIds(order)],
            order.id,
        );
    }
    const messages = stored
        ? await db.chatMessage.findMany({
            where: { conversationId: stored.id },
            orderBy: { createdAt: "asc" },
            take: MESSAGE_LIMIT,
            include: { sender: { select: { id: true, name: true, avatarUrl: true } } },
        })
        : [];

    const peerReadMs = peerLastReadAt ? new Date(peerLastReadAt).getTime() : 0;

    return {
        conversation: {
            ...serializeConversation(order, user, stored),
            peerLastReadAt: peerLastReadAt ?? null,
            unreadCount: 0,
            messages: messages.map((message) => ({
                ...serializeMessage(message, user.id),
                read: message.senderId !== user.id
                    ? true
                    : peerReadMs > 0 && new Date(message.createdAt).getTime() <= peerReadMs,
            })),
        },
    };
};

const assertChatAccess = async ({ orderId, userId, db = prisma }) => {
    const user = await requireChatMember(db, userId);
    const order = await loadOrderForChat(db, orderId);
    requireOrderParticipant(order, user);
    return { user, order };
};

const sendChatMessage = async ({ orderId, userId, body, db = prisma }) => {
    const user = await requireChatMember(db, userId);
    const order = await loadOrderForChat(db, orderId);
    requireOrderParticipant(order, user);

    const availability = chatAvailability(order);
    if (!availability.isOpen) {
        const error = generateError("This chat is closed", 409);
        error.code = "CHAT_CLOSED";
        error.reason = availability.closedReason;
        throw error;
    }

    assertMessageAllowed(body);
    const conversation = await ensureConversation(db, order);

    const recipientIds = order.buyerUserId === user.id
        ? sellerParticipantIds(order)
        : [order.buyerUserId];

    const message = await db.$transaction(async (tx) => {
        const created = await tx.chatMessage.create({
            data: {
                conversationId: conversation.id,
                senderId: user.id,
                body,
            },
            include: { sender: { select: { id: true, name: true, avatarUrl: true } } },
        });

        await tx.conversation.update({
            where: { id: conversation.id },
            data: { updatedAt: new Date() },
        });

        return created;
    });

    const serialized = serializeMessage(message, user.id);
    emitChatMessage({ orderId: order.id, message: serialized });
    emitChatActivity(recipientIds, order.id);

    return { message: serialized };
};

export {
    assertChatAccess,
    getConversation,
    listConversations,
    purgeConversationForOrder,
    sendChatMessage,
};
