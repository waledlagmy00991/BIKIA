import { assertChatAccess, sendChatMessage } from "../features/chat/chat.service.js";

const orderRoom = (orderId) => `order:${orderId}`;

const socketError = (error) => ({
    ok: false,
    code: error?.code ?? "ERROR",
    error: error?.message ?? "Something went wrong",
});

export function registerChatHandlers(io) {
    io.on("connection", (socket) => {
        const userId = socket.data?.user?.userId ?? socket.data?.user?.id;
        if (!userId) return;

        socket.on("chat:join", async (payload, ack) => {
            const orderId = payload?.orderId;
            if (!orderId) return ack?.(socketError(new Error("orderId is required")));
            try {
                await assertChatAccess({ orderId, userId });
                await socket.join(orderRoom(orderId));
                ack?.({ ok: true });
            } catch (error) {
                ack?.(socketError(error));
            }
        });

        socket.on("chat:leave", (payload) => {
            if (payload?.orderId) socket.leave(orderRoom(payload.orderId));
        });

        socket.on("chat:send", async (payload, ack) => {
            const orderId = payload?.orderId;
            const body = typeof payload?.body === "string" ? payload.body.trim() : "";
            if (!orderId || !body) {
                return ack?.(socketError(new Error("orderId and body are required")));
            }
            try {
                const { message } = await sendChatMessage({ orderId, userId, body });
                io.to(orderRoom(orderId)).emit("chat:message", { orderId, message });
                ack?.({ ok: true, message });
            } catch (error) {
                ack?.(socketError(error));
            }
        });
    });
}
