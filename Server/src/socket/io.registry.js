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
