import { Server } from 'socket.io';
import JWT from 'jsonwebtoken';
import { prisma } from '../config/db.js';
import { allowedOrigins } from '../app.js';
import {
    getSupportTicket,
    replySupportTicket,
    updateSupportTicketStatus,
} from '../features/support/support.service.js';
import generateError from '../utils/generate.error.js';

const STAFF_ROLES = ['SUPPORT_TEAM', 'SITE_ADMIN'];
const TICKET_STATUSES = ['OPEN', 'IN_PROGRESS', 'WAITING_FOR_USER', 'RESOLVED', 'CLOSED'];

const ticketRoom = (ticketId) => `ticket:${ticketId}`;
const STAFF_ROOM = 'support:staff';

const isStaff = (user) => STAFF_ROLES.some((role) => user.roles.includes(role));

async function resolveSocketUser(token) {
    if (!token) return null;
    let payload;
    try {
        payload = JWT.verify(token, process.env.ACCESS_TOKEN_SECRET_KEY);
    } catch {
        return null;
    }
    if (!payload?.userId) return null;
    const user = await prisma.user.findUnique({
        where: { id: payload.userId },
        select: {
            id: true,
            companyId: true,
            status: true,
            roles: { select: { name: true } },
        },
    });
    if (!user || user.status !== 'ACTIVE') return null;
    return {
        userId: user.id,
        companyId: user.companyId,
        roles: user.roles.map((role) => role.name),
    };
}

async function canAccessTicket(user, ticket) {
    if (!ticket) return false;
    if (isStaff(user)) return true;
    return ticket.userId === user.userId;
}

export function initSocket(httpServer) {
    const io = new Server(httpServer, {
        cors: {
            origin: allowedOrigins,
            credentials: true,
        },
    });

    io.use(async (socket, next) => {
        try {
            const token = socket.handshake.auth?.token;
            const user = await resolveSocketUser(token);
            if (!user) return next(new Error('Unauthorized'));
            socket.data.user = user;
            next();
        } catch {
            next(new Error('Unauthorized'));
        }
    });

    io.on('connection', (socket) => {
        const user = socket.data.user;
        if (isStaff(user)) socket.join(STAFF_ROOM);

        socket.on('ticket:join', async ({ ticketId } = {}, ack) => {
            try {
                if (!ticketId) throw generateError('Ticket id is required', 400);
                const ticket = await getSupportTicket({
                    ticketId,
                    userId: user.userId,
                    roles: user.roles,
                });
                if (!(await canAccessTicket(user, ticket))) {
                    throw generateError('You cannot access this ticket', 403);
                }
                await socket.join(ticketRoom(ticketId));
                ack?.({ ok: true });
            } catch (error) {
                ack?.({ ok: false, message: error.message });
            }
        });

        socket.on('ticket:leave', ({ ticketId } = {}) => {
            if (ticketId) socket.leave(ticketRoom(ticketId));
        });

        socket.on('ticket:message', async ({ ticketId, message } = {}, ack) => {
            try {
                if (!ticketId || !message?.trim()) {
                    throw generateError('Ticket id and message are required', 400);
                }
                const ticket = await getSupportTicket({
                    ticketId,
                    userId: user.userId,
                    roles: user.roles,
                });
                if (!(await canAccessTicket(user, ticket))) {
                    throw generateError('You cannot access this ticket', 403);
                }
                const result = await replySupportTicket({
                    ticketId,
                    userId: user.userId,
                    roles: user.roles,
                    message: message.trim(),
                });
                const full = await prisma.supportTicketMessage.findUnique({
                    where: { id: result.message.id },
                    include: { sender: { select: { id: true, name: true, email: true } } },
                });
                io.to(ticketRoom(ticketId)).emit('ticket:message', {
                    ticketId,
                    message: full,
                    ticketStatus: result.ticket.status,
                });
                io.to(STAFF_ROOM).emit('ticket:list', { ticketId });
                ack?.({ ok: true, message: full });
            } catch (error) {
                ack?.({ ok: false, message: error.message });
            }
        });

        socket.on('ticket:status', async ({ ticketId, status } = {}, ack) => {
            try {
                if (!isStaff(user)) throw generateError('Staff only', 403);
                if (!ticketId || !TICKET_STATUSES.includes(status)) {
                    throw generateError('Valid ticket id and status are required', 400);
                }
                const updated = await updateSupportTicketStatus({
                    ticketId,
                    status,
                    userId: user.userId,
                });
                io.to(ticketRoom(ticketId)).emit('ticket:status', { ticketId, status: updated.status });
                io.to(STAFF_ROOM).emit('ticket:list', { ticketId });
                ack?.({ ok: true, status: updated.status });
            } catch (error) {
                ack?.({ ok: false, message: error.message });
            }
        });

        socket.on('disconnect', () => {});
    });

    return io;
}
