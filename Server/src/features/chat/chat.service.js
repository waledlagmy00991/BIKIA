import { prisma } from "../../config/db.js";
import generateError from "../../utils/generate.error.js";
import { assertMessageAllowed } from "./chat.moderation.js";
import { notifyCompanyMembers } from "../notifications/user.notification.service.js";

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

const requireOrderParticipant = (order, user) => {
    if (![order.buyerCompanyId, order.sellerCompanyId].includes(user.companyId)) {
        throw generateError("Order not found", 404);
    }
};

const chatAvailability = (order) => {
    if (order.listing?.shippingResponsibility === "PLATFORM") {
        return { isOpen: false, closedReason: "PLATFORM_SHIPPING" };
    }
    if (CLOSED_ORDER_STATUSES.has(order.status)) {
        return { isOpen: false, closedReason: "ORDER_FINALIZED" };
    }
    if (order.shippingStatus === "DELIVERED") {
        return { isOpen: false, closedReason: "SHIPPING_COMPLETED" };
    }
    return { isOpen: true, closedReason: null };
};

const serializeConversation = (order, user, conversation) => {
    const isBuyer = order.buyerCompanyId === user.companyId;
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
};

const listConversations = async ({ userId, db = prisma }) => {
    const user = await requireChatMember(db, userId);

    const orders = await db.order.findMany({
        where: {
            OR: [{ buyerCompanyId: user.companyId }, { sellerCompanyId: user.companyId }],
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

    return orders
        .filter((order) => order.conversation)
        .map((order) => {
            const lastMessage = order.conversation?.messages?.[0] ?? null;

            return {
                ...serializeConversation(order, user, order.conversation),
                lastMessage: lastMessage
                    ? {
                        id: lastMessage.id,
                        body: lastMessage.body,
                        senderId: lastMessage.senderId,
                        mine: lastMessage.senderId === user.id,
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
            };
        })
        .sort((a, b) => {
            const aTime = Date.parse(a.lastMessage?.createdAt ?? a.updatedAt ?? a.createdAt ?? 0);
            const bTime = Date.parse(b.lastMessage?.createdAt ?? b.updatedAt ?? b.createdAt ?? 0);
            return bTime - aTime;
        });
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
    const messages = stored
        ? await db.chatMessage.findMany({
            where: { conversationId: stored.id },
            orderBy: { createdAt: "asc" },
            take: MESSAGE_LIMIT,
            include: { sender: { select: { id: true, name: true, avatarUrl: true } } },
        })
        : [];

    return {
        conversation: {
            ...serializeConversation(order, user, stored),
            messages: messages.map((message) => serializeMessage(message, user.id)),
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

        const recipientCompanyId = order.buyerCompanyId === user.companyId
            ? order.sellerCompanyId
            : order.buyerCompanyId;

        await notifyCompanyMembers(tx, recipientCompanyId, {
            eventKey: `chat-message:${created.id}`,
            type: "CHAT_MESSAGE_RECEIVED",
            message: "You have a new message about an order.",
            resourceType: "Order",
            resourceId: order.id,
        });

        return created;
    });

    return { message: serializeMessage(message, user.id) };
};

export {
    assertChatAccess,
    getConversation,
    listConversations,
    purgeConversationForOrder,
    sendChatMessage,
};
