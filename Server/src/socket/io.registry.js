let io = null;

export const registerIo = (instance) => {
    io = instance;
};

export const getIo = () => io;

const ticketRoom = (ticketId) => `ticket:${ticketId}`;
const STAFF_ROOM = "support:staff";

export const emitTicketMessage = ({ ticketId, message, ticketStatus }) => {
    if (!io || !ticketId) return;
    io.to(ticketRoom(ticketId)).emit("ticket:message", {
        ticketId,
        message,
        ticketStatus,
    });
    io.to(STAFF_ROOM).emit("ticket:message", {
        ticketId,
        message,
        ticketStatus,
    });
    io.to(STAFF_ROOM).emit("ticket:list", { ticketId });
};

export const emitTicketStatus = ({ ticketId, status }) => {
    if (!io || !ticketId) return;
    io.to(ticketRoom(ticketId)).emit("ticket:status", { ticketId, status });
    io.to(STAFF_ROOM).emit("ticket:list", { ticketId });
};

export const emitTicketList = (ticketId) => {
    if (!io) return;
    io.to(STAFF_ROOM).emit("ticket:list", ticketId ? { ticketId } : {});
};

const userRoom = (userId) => `user:${userId}`;
const orderRoom = (orderId) => `order:${orderId}`;

export const emitChatMessage = ({ orderId, message }) => {
    if (!io || !orderId) return;
    io.to(orderRoom(orderId)).emit("chat:message", { orderId, message });
};

export const emitChatRead = ({ orderId, readAt, readerId }) => {
    if (!io || !orderId) return;
    io.to(orderRoom(orderId)).emit("chat:read", { orderId, readAt, readerId });
};

export const emitChatClosed = (orderId) => {
    if (!io || !orderId) return;
    io.to(orderRoom(orderId)).emit("chat:closed", { orderId });
};

export const emitChatActivity = (userIds, orderId) => {
    if (!io || !orderId) return;
    for (const userId of new Set(userIds.filter(Boolean))) {
        io.to(userRoom(userId)).emit("chat:activity", { orderId });
    }
};

export { orderRoom, userRoom };
