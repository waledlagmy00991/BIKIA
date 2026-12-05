import { Server } from "socket.io";
import JWT from "jsonwebtoken";
import { allowedOrigins } from "../app.js";
import { prisma } from "../config/db.js";
import { assertChatAccess, sendChatMessage } from "../features/chat/chat.service.js";

const orderRoom = (orderId) => `order:${orderId}`;

const resolveSocketUser = async (token) => {
    if (!token || typeof token !== "string") return null;
    const raw = token.startsWith("Bearer ") ? token.slice(7) : token;

    let payload;
    try {
        payload = JWT.verify(raw, process.env.ACCESS_TOKEN_SECRET_KEY);
    } catch {
        return null;
    }

    if (!payload?.userId) return null;

    const user = await prisma.user.findUnique({
        where: { id: payload.userId },
        select: { id: true, status: true },
    });

    if (!user || user.status !== "ACTIVE") return null;
    return { userId: user.id };
};

const socketError = (error) => ({
    ok: false,
    code: error?.code ?? "ERROR",
    error: error?.message ?? "Something went wrong",
});

export function initChatSockets(httpServer) {
    const io = new Server(httpServer, {
        cors: { origin: allowedOrigins, credentials: true },
    });

    io.use(async (socket, next) => {
        const auth = socket.handshake.auth?.token ?? socket.handshake.headers?.authorization;
        const user = await resolveSocketUser(auth);
        if (!user) {
            return next(new Error("unauthorized"));
        }
        socket.userId = user.userId;
        next();
    });

    io.on("connection", (socket) => {
        socket.on("chat:join", async (payload, ack) => {
            const orderId = payload?.orderId;
            if (!orderId) return ack?.(socketError(new Error("orderId is required")));
            try {
                await assertChatAccess({ orderId, userId: socket.userId });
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
                const { message } = await sendChatMessage({ orderId, userId: socket.userId, body });
                io.to(orderRoom(orderId)).emit("chat:message", { orderId, message });
                ack?.({ ok: true, message });
            } catch (error) {
                ack?.(socketError(error));
            }
        });
    });

    return io;
}
