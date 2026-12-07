import { prisma } from "../../config/db.js";
import generateError from "../../utils/generate.error.js";
import { notifySiteAdmins, writeAdminAudit } from "../admin/admin.audit.service.js";
import { reviewListing } from "../admin/site.admin.service.js";
import { openOrderDispute } from "../auction/order.service.js";
import { notifyRoleUsers, notifyUser } from "../notifications/user.notification.service.js";
import { emitTicketList, emitTicketMessage, emitTicketStatus } from "../../socket/io.registry.js";

const TICKET_STATUSES = new Set([
    "OPEN",
    "IN_PROGRESS",
    "WAITING_FOR_USER",
    "RESOLVED",
    "CLOSED",
]);
const REPORT_STATUSES = new Set(["UNDER_REVIEW", "RESOLVED", "DISMISSED"]);
const REPORT_RESOURCE_TYPES = new Set([
    "LISTING",
    "AUCTION",
    "ORDER",
    "DISPUTE",
    "USER",
    "COMPANY",
    "OTHER",
]);
const SUPPORT_ROLES = new Set(["SUPPORT_TEAM", "SITE_ADMIN"]);

const pageArgs = (page, limit) => {
    const currentPage = page === undefined ? 1 : Number(page);
    const pageSize = limit === undefined ? 20 : Number(limit);
    if (!Number.isInteger(currentPage) || currentPage < 1) {
        throw generateError("page must be a positive integer", 400);
    }
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
        throw generateError("limit must be an integer between 1 and 100", 400);
    }
    return { page: currentPage, limit: pageSize, skip: (currentPage - 1) * pageSize };
};

const paginated = (items, total, page, limit) => ({ items, total, page, limit });

const requireSupportStaff = (roles) => {
    if (!roles?.some((role) => SUPPORT_ROLES.has(role))) {
        throw generateError("SUPPORT_TEAM or SITE_ADMIN role is required", 403);
    }
};

const ACTIVE_TICKET_STATUSES = ["OPEN", "IN_PROGRESS", "WAITING_FOR_USER"];

const assertNoActiveTicket = async (tx, userId) => {
    const active = await tx.supportTicket.findFirst({
        where: { userId, status: { in: ACTIVE_TICKET_STATUSES } },
        select: { id: true },
    });
    if (active) {
        throw generateError("You already have an open support ticket. Please wait for it to be closed before opening a new one.", 409);
    }
};

const createSupportTicket = async ({ userId, subject, description, orderId, db = prisma }) => {
    const ticket = await db.$transaction(async (tx) => {
        await assertNoActiveTicket(tx, userId);
        if (orderId) {
            const [order, user] = await Promise.all([
                tx.order.findUnique({
                    where: { id: orderId },
                    select: { id: true, buyerCompanyId: true, sellerCompanyId: true },
                }),
                tx.user.findUnique({
                    where: { id: userId },
                    select: { id: true, companyId: true, roles: { select: { name: true } } },
                }),
            ]);
            const isStaff = user?.roles?.some((role) => SUPPORT_ROLES.has(role.name));
            const isParty = order && user?.companyId &&
                [order.buyerCompanyId, order.sellerCompanyId].includes(user.companyId);
            if (!order || (!isStaff && !isParty)) {
                throw generateError("Order not found", 404);
            }
        }

        const ticket = await tx.supportTicket.create({
            data: { userId, subject, description, ...(orderId && { orderId }) },
        });
        await tx.supportTicketMessage.create({
            data: { ticketId: ticket.id, senderId: userId, message: description },
        });
        await notifyRoleUsers(tx, ["SUPPORT_TEAM"], {
            eventKey: `support-ticket-created:${ticket.id}`,
            type: "SUPPORT_TICKET_CREATED",
            message: "A user submitted a support ticket.",
            resourceType: "SupportTicket",
            resourceId: ticket.id,
        });
        return ticket;
    });
    emitTicketList(ticket.id);
    return ticket;
};

const reportOrderNotReceived = async ({ orderId, userId, companyId, reason, db = prisma }) => {
    await assertNoActiveTicket(db, userId);
    const dispute = await openOrderDispute({ orderId, userId, companyId, reason, db });
    const ticket = await createSupportTicket({
        userId,
        subject: "Order not received",
        description: reason,
        orderId,
        db,
    });

    return { dispute, ticket };
};

const updateOwnSupportTicketStatus = async ({ ticketId, userId, status, db = prisma }) => {
    const updated = await db.$transaction(async (tx) => {
        const ticket = await tx.supportTicket.findUnique({ where: { id: ticketId } });
        if (!ticket || ticket.userId !== userId) {
            throw generateError("Support ticket not found", 404);
        }
        if (!["CLOSED", "RESOLVED"].includes(status)) {
            throw generateError("Invalid ticket status", 400);
        }
        if (ticket.status === status) {
            throw generateError("Ticket already has this status", 409);
        }
        if (ticket.status === "CLOSED") {
            throw generateError("Ticket is already closed", 409);
        }
        return tx.supportTicket.update({
            where: { id: ticketId },
            data: { status },
        });
    });
    emitTicketStatus({ ticketId, status: updated.status });
    return updated;
};

const closeOwnSupportTicket = async ({ ticketId, userId, db = prisma }) =>
    updateOwnSupportTicketStatus({ ticketId, userId, status: "CLOSED", db });

const listOwnSupportTickets = async ({ userId, status, page, limit, db = prisma }) => {
    if (status && !TICKET_STATUSES.has(status)) {
        throw generateError("Invalid ticket status", 400);
    }
    const pagination = pageArgs(page, limit);
    const where = { userId, ...(status && { status }) };
    const [items, total] = await Promise.all([
        db.supportTicket.findMany({
            where,
            include: {
                assignedTo: { select: { id: true, name: true } },
                order: {
                    select: {
                        id: true,
                        status: true,
                        shippingStatus: true,
                        listing: { select: { id: true, title: true } },
                    },
                },
            },
            orderBy: { createdAt: "desc" },
            skip: pagination.skip,
            take: pagination.limit,
        }),
        db.supportTicket.count({ where }),
    ]);
    return paginated(items, total, pagination.page, pagination.limit);
};

const listSupportTickets = async ({ status, assigneeId, page, limit, db = prisma }) => {
    if (status && !TICKET_STATUSES.has(status)) {
        throw generateError("Invalid ticket status", 400);
    }
    const pagination = pageArgs(page, limit);
    const where = {
        ...(status && { status }),
        ...(assigneeId && { assignedToId: assigneeId }),
    };
    const [items, total] = await Promise.all([
        db.supportTicket.findMany({
            where,
            include: {
                user: { select: { id: true, name: true, email: true, status: true } },
                assignedTo: { select: { id: true, name: true } },
            },
            orderBy: { createdAt: "desc" },
            skip: pagination.skip,
            take: pagination.limit,
        }),
        db.supportTicket.count({ where }),
    ]);
    return paginated(items, total, pagination.page, pagination.limit);
};

const listSupportTeam = async ({ db = prisma }) => {
    return db.user.findMany({
        where: {
            status: "ACTIVE",
            roles: { some: { name: "SUPPORT_TEAM" } },
        },
        select: { id: true, name: true, email: true },
        orderBy: { name: "asc" },
    });
};

const listSupportConversations = async ({ status, limit = 100, db = prisma }) => {
    if (status && !TICKET_STATUSES.has(status)) {
        throw generateError("Invalid ticket status", 400);
    }
    const take = Math.min(Math.max(Number(limit) || 100, 1), 200);
    const tickets = await db.supportTicket.findMany({
        where: status ? { status } : {},
        orderBy: { createdAt: "desc" },
        take,
        include: {
            user: { select: { id: true, name: true, email: true, phone: true } },
            messages: {
                orderBy: { createdAt: "desc" },
                take: 1,
                include: { sender: { select: { id: true, name: true, email: true, avatarUrl: true } } },
            },
        },
    });

    const bucket = (ticketStatus) => {
        if (ticketStatus === "OPEN") return 0;
        if (ticketStatus === "RESOLVED" || ticketStatus === "CLOSED") return 2;
        return 1;
    };

    const activityAt = (ticket) =>
        ticket.messages[0]?.createdAt ?? ticket.updatedAt ?? ticket.createdAt;

    tickets.sort((a, b) => {
        const bucketDiff = bucket(a.status) - bucket(b.status);
        if (bucketDiff !== 0) return bucketDiff;
        return new Date(activityAt(b)) - new Date(activityAt(a));
    });

    return tickets;
};

const getSupportTicket = async ({ ticketId, userId, roles, db = prisma }) => {
    const ticket = await db.supportTicket.findUnique({
        where: { id: ticketId },
        include: {
            user: { select: { id: true, name: true, email: true, avatarUrl: true } },
            assignedTo: { select: { id: true, name: true } },
            order: {
                select: {
                    id: true,
                    status: true,
                    shippingStatus: true,
                    amount: true,
                    listing: { select: { id: true, title: true } },
                },
            },
            messages: {
                orderBy: { createdAt: "asc" },
                include: { sender: { select: { id: true, name: true, avatarUrl: true } } },
            },
        },
    });
    if (!ticket) {
        throw generateError("Support ticket not found", 404);
    }
    const isStaff = roles?.some((role) => SUPPORT_ROLES.has(role));
    if (!isStaff && ticket.userId !== userId) {
        throw generateError("Support ticket not found", 404);
    }
    const visibleMessages = (isStaff
        ? ticket.messages
        : ticket.messages.filter((message) => !message.isInternal)
    ).map((message) => ({ ...message, mine: message.senderId === userId }));

    if (visibleMessages.length === 0 && ticket.description) {
        visibleMessages.push({
            id: `${ticket.id}:description`,
            ticketId: ticket.id,
            senderId: ticket.userId,
            message: ticket.description,
            isInternal: false,
            createdAt: ticket.createdAt,
            sender: ticket.user,
            mine: ticket.userId === userId,
        });
    }

    return { ...ticket, messages: visibleMessages };
};

const replySupportTicket = async ({ ticketId, userId, roles, message, db = prisma }) => {
    const { message: created, ticketStatus } = await db.$transaction(async (tx) => {
        const ticket = await tx.supportTicket.findUnique({ where: { id: ticketId } });
        if (!ticket) {
            throw generateError("Support ticket not found", 404);
        }
        const isStaff = roles?.some((role) => SUPPORT_ROLES.has(role));
        if (!isStaff && ticket.userId !== userId) {
            throw generateError("Support ticket not found", 404);
        }
        if (!isStaff && ["RESOLVED", "CLOSED"].includes(ticket.status)) {
            throw generateError("Replies are not allowed on this ticket", 409);
        }
        const created = await tx.supportTicketMessage.create({
            data: {
                ticketId,
                senderId: userId,
                message,
                isInternal: false,
            },
        });
        const updatedTicket = await tx.supportTicket.update({
            where: { id: ticketId },
            data: { status: ticket.status === "CLOSED" ? "CLOSED" : "IN_PROGRESS" },
        });
        if (isStaff) {
            await notifyUser(tx, ticket.userId, {
                eventKey: `support-ticket-message:${created.id}`,
                type: "SUPPORT_TICKET_REPLY",
                message: "Support replied to your ticket.",
                resourceType: "SupportTicket",
                resourceId: ticketId,
            });
        } else if (ticket.assignedToId) {
            await notifyUser(tx, ticket.assignedToId, {
                eventKey: `support-ticket-message:${created.id}`,
                type: "SUPPORT_TICKET_REPLY",
                message: "A user replied to a support ticket assigned to you.",
                resourceType: "SupportTicket",
                resourceId: ticketId,
            });
        } else {
            await notifyRoleUsers(tx, ["SUPPORT_TEAM"], {
                eventKey: `support-ticket-message:${created.id}`,
                type: "SUPPORT_TICKET_REPLY",
                message: "A user replied to a support ticket.",
                resourceType: "SupportTicket",
                resourceId: ticketId,
            });
        }
        return { message: created, ticketStatus: updatedTicket.status };
    });

    const full = await prisma.supportTicketMessage.findUnique({
        where: { id: created.id },
        include: { sender: { select: { id: true, name: true, email: true, avatarUrl: true } } },
    });
    emitTicketMessage({ ticketId, message: full ?? created, ticketStatus });
    return created;
};

const addSupportTicketInternalNote = async ({ ticketId, userId, roles, message, db = prisma }) => {
    requireSupportStaff(roles);
    return db.$transaction(async (tx) => {
        const ticket = await tx.supportTicket.findUnique({ where: { id: ticketId } });
        if (!ticket) {
            throw generateError("Support ticket not found", 404);
        }
        const created = await tx.supportTicketMessage.create({
            data: { ticketId, senderId: userId, message, isInternal: true },
        });
        await writeAdminAudit(tx, {
            actorId: userId,
            action: "SUPPORT_TICKET_INTERNAL_NOTE",
            resourceType: "SupportTicket",
            resourceId: ticketId,
            details: { ticketId },
        });
        return created;
    });
};

const updateSupportTicketStatus = async ({ ticketId, userId, status, db = prisma }) => {
    if (!TICKET_STATUSES.has(status)) {
        throw generateError("Invalid ticket status", 400);
    }
    const updated = await db.$transaction(async (tx) => {
        const ticket = await tx.supportTicket.findUnique({ where: { id: ticketId } });
        if (!ticket) {
            throw generateError("Support ticket not found", 404);
        }
        const updated = await tx.supportTicket.update({
            where: { id: ticketId },
            data: { status },
        });
        await writeAdminAudit(tx, {
            actorId: userId,
            action: "SUPPORT_TICKET_STATUS_UPDATED",
            resourceType: "SupportTicket",
            resourceId: ticketId,
            details: { previousStatus: ticket.status, status },
        });
        await notifyUser(tx, ticket.userId, {
            eventKey: `support-ticket-status:${ticketId}:${status}`,
            type: "SUPPORT_TICKET_STATUS",
            message: `Your support ticket status changed to ${status}.`,
            resourceType: "SupportTicket",
            resourceId: ticketId,
            payload: { status },
        });
        return updated;
    });
    emitTicketStatus({ ticketId, status: updated.status });
    return updated;
};

const assignSupportTicket = async ({ ticketId, assigneeId, actorId, db = prisma }) => {
    return db.$transaction(async (tx) => {
        const [ticket, assignee] = await Promise.all([
            tx.supportTicket.findUnique({ where: { id: ticketId } }),
            tx.user.findUnique({
                where: { id: assigneeId },
                include: { roles: { select: { name: true } } },
            }),
        ]);
        if (!ticket) {
            throw generateError("Support ticket not found", 404);
        }
        if (
            !assignee ||
            assignee.status !== "ACTIVE" ||
            !assignee.roles.some((role) => role.name === "SUPPORT_TEAM")
        ) {
            throw generateError("Assignee must be an active SUPPORT_TEAM user", 400);
        }
        const updated = await tx.supportTicket.update({
            where: { id: ticketId },
            data: { assignedToId: assigneeId },
        });
        await writeAdminAudit(tx, {
            actorId,
            action: "SUPPORT_TICKET_ASSIGNED",
            resourceType: "SupportTicket",
            resourceId: ticketId,
            details: { assigneeId },
        });
        await notifyUser(tx, assigneeId, {
            eventKey: `support-ticket-assigned:${ticketId}:${assigneeId}`,
            type: "SUPPORT_TICKET_ASSIGNED",
            message: "A support ticket was assigned to you.",
            resourceType: "SupportTicket",
            resourceId: ticketId,
        });
        return updated;
    });
};

const createSupportReport = async ({ reporterId, resourceType, resourceId, reason, db = prisma }) => {
    if (!REPORT_RESOURCE_TYPES.has(resourceType)) {
        throw generateError("Invalid report resource type", 400);
    }
    const resourceDelegates = {
        LISTING: db.listing,
        AUCTION: db.auction,
        ORDER: db.order,
        DISPUTE: db.orderDispute,
        USER: db.user,
        COMPANY: db.company,
    };
    if (resourceType !== "OTHER") {
        const exists = await resourceDelegates[resourceType]?.findUnique({
            where: { id: resourceId },
            select: { id: true },
        });
        if (!exists) {
            throw generateError("Reported resource not found", 404);
        }
    }
    return db.$transaction(async (tx) => {
        const report = await tx.supportReport.create({
            data: { reporterId, resourceType, resourceId, reason },
        });
        await notifyRoleUsers(tx, ["SUPPORT_TEAM"], {
            eventKey: `support-report-created:${report.id}`,
            type: "SUPPORT_REPORT_CREATED",
            message: "A user submitted a report for review.",
            resourceType: "SupportReport",
            resourceId: report.id,
        });
        return report;
    });
};

const listOwnReports = async ({ reporterId, page, limit, db = prisma }) => {
    const pagination = pageArgs(page, limit);
    const where = { reporterId };
    const [items, total] = await Promise.all([
        db.supportReport.findMany({
            where,
            orderBy: { createdAt: "desc" },
            skip: pagination.skip,
            take: pagination.limit,
        }),
        db.supportReport.count({ where }),
    ]);
    return paginated(items, total, pagination.page, pagination.limit);
};

const listSupportReports = async ({ status, resourceType, page, limit, db = prisma }) => {
    if (status && !["OPEN", "UNDER_REVIEW", "ESCALATED", "RESOLVED", "DISMISSED"].includes(status)) {
        throw generateError("Invalid report status", 400);
    }
    if (resourceType && !REPORT_RESOURCE_TYPES.has(resourceType)) {
        throw generateError("Invalid report resource type", 400);
    }
    const pagination = pageArgs(page, limit);
    const where = {
        ...(status && { status }),
        ...(resourceType && { resourceType }),
    };
    const [items, total] = await Promise.all([
        db.supportReport.findMany({
            where,
            include: { reporter: { select: { id: true, name: true, email: true } } },
            orderBy: { createdAt: "desc" },
            skip: pagination.skip,
            take: pagination.limit,
        }),
        db.supportReport.count({ where }),
    ]);
    return paginated(items, total, pagination.page, pagination.limit);
};

const getSupportReport = async ({ reportId, userId, roles, db = prisma }) => {
    const report = await db.supportReport.findUnique({
        where: { id: reportId },
        include: {
            reporter: { select: { id: true, name: true, email: true } },
            resolvedBy: { select: { id: true, name: true } },
        },
    });
    if (!report) {
        throw generateError("Report not found", 404);
    }
    if (!roles?.some((role) => SUPPORT_ROLES.has(role)) && report.reporterId !== userId) {
        throw generateError("Report not found", 404);
    }
    return report;
};

const reviewSupportReport = async ({ reportId, actorId, status, resolutionReason, db = prisma }) => {
    if (!REPORT_STATUSES.has(status)) {
        throw generateError("Report status must be UNDER_REVIEW, RESOLVED, or DISMISSED", 400);
    }
    return db.$transaction(async (tx) => {
        const report = await tx.supportReport.findUnique({ where: { id: reportId } });
        if (!report) {
            throw generateError("Report not found", 404);
        }
        const updated = await tx.supportReport.update({
            where: { id: reportId },
            data: {
                status,
                resolvedById: status === "UNDER_REVIEW" ? null : actorId,
                resolutionReason: status === "UNDER_REVIEW"
                    ? null
                    : typeof resolutionReason === "string" && resolutionReason.trim()
                        ? resolutionReason.trim()
                        : null,
            },
        });
        await writeAdminAudit(tx, {
            actorId,
            action: "SUPPORT_REPORT_REVIEWED",
            resourceType: "SupportReport",
            resourceId: reportId,
            details: { previousStatus: report.status, status },
        });
        await notifyUser(tx, report.reporterId, {
            eventKey: `support-report-status:${report.id}:${status}`,
            type: "SUPPORT_REPORT_STATUS",
            message: `Your report status changed to ${status}.`,
            resourceType: "SupportReport",
            resourceId: report.id,
            payload: { status },
        });
        return updated;
    });
};

const escalateReport = async ({ reportId, actorId, reason, db = prisma }) => {
    return db.$transaction(async (tx) => {
        const report = await tx.supportReport.findUnique({ where: { id: reportId } });
        if (!report) {
            throw generateError("Report not found", 404);
        }
        const updated = await tx.supportReport.update({
            where: { id: reportId },
            data: { status: "ESCALATED", resolutionReason: reason },
        });
        const note = await tx.supportNote.create({
            data: { actorId, resourceType: "SupportReport", resourceId: reportId, note: reason },
        });
        await writeAdminAudit(tx, {
            actorId,
            action: "SUPPORT_REPORT_ESCALATED",
            resourceType: "SupportReport",
            resourceId: reportId,
            reason,
        });
        await notifySiteAdmins(tx, {
            eventKey: `support-report-escalated:${note.id}`,
            type: "SUPPORT_REPORT_ESCALATED",
            message: "Support escalated a report for administrative review.",
            resourceType: "SupportReport",
            resourceId: reportId,
        });
        await notifyUser(tx, report.reporterId, {
            eventKey: `support-report-escalated:${note.id}`,
            type: "SUPPORT_REPORT_ESCALATED",
            message: "Your report was escalated for further review.",
            resourceType: "SupportReport",
            resourceId: reportId,
        });
        return updated;
    });
};

const addReportNote = async ({ reportId, actorId, note, db = prisma }) => {
    return db.$transaction(async (tx) => {
        const report = await tx.supportReport.findUnique({ where: { id: reportId } });
        if (!report) {
            throw generateError("Report not found", 404);
        }
        return tx.supportNote.create({
            data: { actorId, resourceType: "SupportReport", resourceId: reportId, note },
        });
    });
};

const listEscalatedListings = async ({ page, limit, db = prisma }) => {
    const pagination = pageArgs(page, limit);
    const where = { status: "PENDING_MANUAL_REVIEW" };
    const [items, total] = await Promise.all([
        db.listing.findMany({
            where,
            include: {
                company: { select: { id: true, name: true, verificationStatus: true } },
                category: { select: { id: true, name: true } },
                media: { orderBy: { displayOrder: "asc" } },
                reviews: { orderBy: { createdAt: "desc" }, take: 10 },
            },
            orderBy: { updatedAt: "desc" },
            skip: pagination.skip,
            take: pagination.limit,
        }),
        db.listing.count({ where }),
    ]);
    return paginated(items, total, pagination.page, pagination.limit);
};

const getSupportListing = async ({ listingId, db = prisma }) => {
    const listing = await db.listing.findUnique({
        where: { id: listingId },
        include: {
            company: { select: { id: true, name: true, verificationStatus: true, status: true } },
            category: true,
            media: { orderBy: { displayOrder: "asc" } },
            reviews: { orderBy: { createdAt: "desc" } },
            auction: true,
        },
    });
    if (!listing) {
        throw generateError("Listing not found", 404);
    }
    return listing;
};

const reviewListingForSupport = async ({ listingId, actorId, decision, reason, db = prisma }) => {
    return reviewListing({
        listingId,
        actorId,
        decision,
        reason,
        reviewerType: "SUPPORT",
        requireManualReview: true,
        allowAuctionCancellation: false,
        db,
    });
};

const addListingNote = async ({ listingId, actorId, note, db = prisma }) => {
    return db.$transaction(async (tx) => {
        if (!await tx.listing.findUnique({ where: { id: listingId } })) {
            throw generateError("Listing not found", 404);
        }
        return tx.supportNote.create({
            data: { actorId, resourceType: "Listing", resourceId: listingId, note },
        });
    });
};

const escalateListing = async ({ listingId, actorId, reason, db = prisma }) => {
    return db.$transaction(async (tx) => {
        if (!await tx.listing.findUnique({ where: { id: listingId } })) {
            throw generateError("Listing not found", 404);
        }
        const note = await tx.supportNote.create({
            data: { actorId, resourceType: "Listing", resourceId: listingId, note: `ESCALATED TO SITE_ADMIN: ${reason}` },
        });
        await writeAdminAudit(tx, {
            actorId,
            action: "SUPPORT_LISTING_ESCALATED",
            resourceType: "Listing",
            resourceId: listingId,
            reason,
        });
        await notifySiteAdmins(tx, {
            eventKey: `support-listing-escalated:${note.id}`,
            type: "SUPPORT_LISTING_ESCALATED",
            message: "Support escalated a listing review for administrative attention.",
            resourceType: "Listing",
            resourceId: listingId,
        });
        return note;
    });
};

const listEscalatedAuctions = async ({ page, limit, db = prisma }) => {
    const pagination = pageArgs(page, limit);
    const where = { listing: { status: "PENDING_MANUAL_REVIEW" } };
    const [items, total] = await Promise.all([
        db.auction.findMany({
            where,
            include: {
                listing: {
                    include: {
                        media: { orderBy: { displayOrder: "asc" } },
                        reviews: { orderBy: { createdAt: "desc" }, take: 10 },
                    },
                },
                _count: { select: { bids: true, deposits: true } },
            },
            orderBy: { updatedAt: "desc" },
            skip: pagination.skip,
            take: pagination.limit,
        }),
        db.auction.count({ where }),
    ]);
    return paginated(items, total, pagination.page, pagination.limit);
};

const getSupportAuction = async ({ auctionId, db = prisma }) => {
    const auction = await db.auction.findUnique({
        where: { id: auctionId },
        include: {
            listing: {
                include: {
                    media: { orderBy: { displayOrder: "asc" } },
                    reviews: { orderBy: { createdAt: "desc" } },
                    company: { select: { id: true, name: true, verificationStatus: true } },
                },
            },
            bids: { orderBy: [{ amount: "desc" }, { createdAt: "asc" }] },
            deposits: true,
        },
    });
    if (!auction) {
        throw generateError("Auction not found", 404);
    }
    if (auction.listing.status !== "PENDING_MANUAL_REVIEW") {
        throw generateError("This auction is not AI-escalated for support review", 409);
    }
    return auction;
};

const addAuctionNote = async ({ auctionId, actorId, note, db = prisma }) => {
    return db.$transaction(async (tx) => {
        const auction = await tx.auction.findUnique({
            where: { id: auctionId },
            include: { listing: { select: { status: true } } },
        });
        if (!auction) {
            throw generateError("Auction not found", 404);
        }
        if (auction.listing.status !== "PENDING_MANUAL_REVIEW") {
            throw generateError("This auction is not AI-escalated for support review", 409);
        }
        return tx.supportNote.create({
            data: { actorId, resourceType: "Auction", resourceId: auctionId, note },
        });
    });
};

const escalateAuction = async ({ auctionId, actorId, reason, db = prisma }) => {
    return db.$transaction(async (tx) => {
        const auction = await tx.auction.findUnique({
            where: { id: auctionId },
            include: { listing: { select: { status: true } } },
        });
        if (!auction) {
            throw generateError("Auction not found", 404);
        }
        if (auction.listing.status !== "PENDING_MANUAL_REVIEW") {
            throw generateError("This auction is not AI-escalated for support review", 409);
        }
        const note = await tx.supportNote.create({
            data: {
                actorId,
                resourceType: "Auction",
                resourceId: auctionId,
                note: `ESCALATED TO SITE_ADMIN: ${reason}`,
            },
        });
        await writeAdminAudit(tx, {
            actorId,
            action: "SUPPORT_AUCTION_ESCALATED",
            resourceType: "Auction",
            resourceId: auctionId,
            reason,
        });
        await notifySiteAdmins(tx, {
            eventKey: `support-auction-escalated:${note.id}`,
            type: "SUPPORT_AUCTION_ESCALATED",
            message: "Support escalated an auction review for administrative attention.",
            resourceType: "Auction",
            resourceId: auctionId,
        });
        return note;
    });
};

const reviewAuctionForSupport = async ({
    auctionId,
    actorId,
    decision,
    findings,
    db = prisma,
}) => {
    if (!["INVESTIGATED", "ESCALATE", "REQUEST_CHANGES"].includes(decision)) {
        throw generateError(
            "Decision must be INVESTIGATED, ESCALATE, or REQUEST_CHANGES",
            400
        );
    }
    if (
        typeof findings !== "string" ||
        !findings.trim() ||
        findings.trim().length > 5000
    ) {
        throw generateError("findings must contain 1-5000 characters", 400);
    }

    return db.$transaction(async (tx) => {
        const auction = await tx.auction.findUnique({
            where: { id: auctionId },
            include: { listing: { select: { id: true, status: true } } },
        });
        if (!auction) {
            throw generateError("Auction not found", 404);
        }
        if (auction.listing.status !== "PENDING_MANUAL_REVIEW") {
            throw generateError(
                "This auction is not AI-escalated for support review",
                409
            );
        }

        const note = await tx.supportNote.create({
            data: {
                actorId,
                resourceType: "Auction",
                resourceId: auctionId,
                note:
                    decision === "ESCALATE"
                        ? `ESCALATED TO SITE_ADMIN: ${findings.trim()}`
                        : decision === "REQUEST_CHANGES"
                            ? `REQUEST CHANGES: ${findings.trim()}`
                            : `INVESTIGATED: ${findings.trim()}`,
            },
        });
        await writeAdminAudit(tx, {
            actorId,
            action: `SUPPORT_AUCTION_${decision}`,
            resourceType: "Auction",
            resourceId: auctionId,
            reason: findings.trim(),
        });
        if (decision === "ESCALATE") {
            await notifySiteAdmins(tx, {
                eventKey: `support-auction-escalated:${note.id}`,
                type: "SUPPORT_AUCTION_ESCALATED",
                message: "Support escalated an auction review for administrative attention.",
                resourceType: "Auction",
                resourceId: auctionId,
            });
        }
        return note;
    });
};

const listSupportOrders = async ({ status, q, page, limit, db = prisma }) => {
    if (
        status &&
        !["AWAITING_PAYMENT", "ESCROW", "DISPUTED", "COMPLETED", "REFUNDED", "CANCELLED"].includes(status)
    ) {
        throw generateError("Invalid order status", 400);
    }
    const pagination = pageArgs(page, limit);
    const uuidQuery = typeof q === "string" &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(q)
        ? q
        : null;
    const where = {
        ...(status && { status }),
        ...(q && {
            OR: [
                ...(uuidQuery ? [{ id: uuidQuery }] : []),
                { listing: { title: { contains: q, mode: "insensitive" } } },
            ],
        }),
    };
    const [items, total] = await Promise.all([
        db.order.findMany({
            where,
            include: {
                listing: { select: { id: true, title: true } },
                buyerCompany: { select: { id: true, name: true } },
                sellerCompany: { select: { id: true, name: true } },
                purchaseRequest: { select: { id: true, status: true, paymentDeadline: true } },
                dispute: true,
            },
            orderBy: { createdAt: "desc" },
            skip: pagination.skip,
            take: pagination.limit,
        }),
        db.order.count({ where }),
    ]);
    return paginated(items, total, pagination.page, pagination.limit);
};

const getSupportOrder = async ({ orderId, db = prisma }) => {
    const order = await db.order.findUnique({
        where: { id: orderId },
        include: {
            listing: true,
            auction: true,
            buyerCompany: { select: { id: true, name: true, email: true } },
            sellerCompany: { select: { id: true, name: true, email: true } },
            buyer: { select: { id: true, name: true, email: true, status: true } },
            purchaseRequest: {
                select: {
                    id: true,
                    status: true,
                    paymentDeadline: true,
                    requestedQuantity: true,
                    agreedUnitPrice: true,
                    listingSnapshot: true,
                },
            },
            dispute: { include: { evidence: true } },
            walletTransactions: {
                orderBy: { createdAt: "asc" },
                include: { actor: { select: { id: true, name: true } } },
            },
        },
    });
    if (!order) {
        throw generateError("Order not found", 404);
    }
    return order;
};

const addOrderNote = async ({ orderId, actorId, note, db = prisma }) => {
    return db.$transaction(async (tx) => {
        if (!await tx.order.findUnique({ where: { id: orderId } })) {
            throw generateError("Order not found", 404);
        }
        return tx.supportNote.create({
            data: { actorId, resourceType: "Order", resourceId: orderId, note },
        });
    });
};

const listSupportDisputes = async ({ status, page, limit, db = prisma }) => {
    if (status && !["OPEN", "RESOLVED"].includes(status)) {
        throw generateError("Invalid dispute status", 400);
    }
    const pagination = pageArgs(page, limit);
    const where = status ? { status } : {};
    const [items, total] = await Promise.all([
        db.orderDispute.findMany({
            where,
            include: {
                order: {
                    include: {
                        buyerCompany: { select: { id: true, name: true } },
                        sellerCompany: { select: { id: true, name: true } },
                    },
                },
                evidence: { orderBy: { createdAt: "asc" } },
            },
            orderBy: { createdAt: "desc" },
            skip: pagination.skip,
            take: pagination.limit,
        }),
        db.orderDispute.count({ where }),
    ]);
    return paginated(items, total, pagination.page, pagination.limit);
};

const getSupportDispute = async ({ disputeId, db = prisma }) => {
    const dispute = await db.orderDispute.findUnique({
        where: { id: disputeId },
        include: {
            order: {
                include: {
                    listing: true,
                    buyerCompany: { select: { id: true, name: true } },
                    sellerCompany: { select: { id: true, name: true } },
                    walletTransactions: { orderBy: { createdAt: "asc" } },
                },
            },
            openedBy: { select: { id: true, name: true, email: true } },
            openedByCompany: { select: { id: true, name: true } },
            evidence: {
                include: { submittedBy: { select: { id: true, name: true } } },
                orderBy: { createdAt: "asc" },
            },
        },
    });
    if (!dispute) {
        throw generateError("Dispute not found", 404);
    }
    return dispute;
};

const addDisputeEvidence = async ({ disputeId, userId, companyId, description, url, db = prisma }) => {
    if (url !== undefined && url !== null && url !== "") {
        try {
            const parsed = new URL(url);
            if (!["http:", "https:"].includes(parsed.protocol)) {
                throw new Error();
            }
        } catch {
            throw generateError("Evidence URL must use HTTP or HTTPS", 400);
        }
    }
    return db.$transaction(async (tx) => {
        const dispute = await tx.orderDispute.findUnique({
            where: { id: disputeId },
            include: { order: true },
        });
        if (!dispute || ![dispute.order.buyerCompanyId, dispute.order.sellerCompanyId].includes(companyId)) {
            throw generateError("Dispute not found", 404);
        }
        const evidence = await tx.disputeEvidence.create({
            data: {
                disputeId,
                submittedById: userId,
                description,
                ...(url ? { url } : {}),
            },
        });
        await notifyRoleUsers(tx, ["SUPPORT_TEAM"], {
            eventKey: `dispute-evidence-added:${evidence.id}`,
            type: "DISPUTE_EVIDENCE_ADDED",
            message: "A party submitted new evidence for a dispute.",
            resourceType: "OrderDispute",
            resourceId: disputeId,
        });
        return evidence;
    });
};

const addDisputeNote = async ({ disputeId, actorId, note, db = prisma }) => {
    return db.$transaction(async (tx) => {
        if (!await tx.orderDispute.findUnique({ where: { id: disputeId } })) {
            throw generateError("Dispute not found", 404);
        }
        return tx.supportNote.create({
            data: { actorId, resourceType: "Dispute", resourceId: disputeId, note },
        });
    });
};

const escalateDispute = async ({ disputeId, actorId, reason, db = prisma }) => {
    return db.$transaction(async (tx) => {
        const dispute = await tx.orderDispute.findUnique({ where: { id: disputeId } });
        if (!dispute) {
            throw generateError("Dispute not found", 404);
        }
        if (dispute.status === "RESOLVED") {
            throw generateError("Resolved disputes cannot be escalated", 409);
        }
        const note = await tx.supportNote.create({
            data: {
                actorId,
                resourceType: "Dispute",
                resourceId: disputeId,
                note: `ESCALATED TO SITE_ADMIN: ${reason}`,
            },
        });
        await writeAdminAudit(tx, {
            actorId,
            action: "SUPPORT_DISPUTE_ESCALATED",
            resourceType: "OrderDispute",
            resourceId: disputeId,
            reason,
        });
        await notifySiteAdmins(tx, {
            eventKey: `support-dispute-escalated:${note.id}`,
            type: "SUPPORT_DISPUTE_ESCALATED",
            message: "Support escalated a dispute for final administrative review.",
            resourceType: "OrderDispute",
            resourceId: disputeId,
        });
        return note;
    });
};

const getSupportUser = async ({ userId, db = prisma }) => {
    const user = await db.user.findUnique({
        where: { id: userId },
        select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            status: true,
            createdAt: true,
            company: {
                select: { id: true, name: true, status: true, verificationStatus: true, isPlatformAccount: true },
            },
            roles: { select: { name: true } },
        },
    });
    if (!user) {
        throw generateError("User not found", 404);
    }
    return user;
};

const getSupportCompany = async ({ companyId, db = prisma }) => {
    const company = await db.company.findUnique({
        where: { id: companyId },
        select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            status: true,
            verificationStatus: true,
            country: true,
            city: true,
            street: true,
            isPlatformAccount: true,
            wallet: { select: { id: true, balance: true, lockedBalance: true, updatedAt: true } },
            users: {
                select: { id: true, name: true, email: true, status: true, roles: { select: { name: true } } },
            },
        },
    });
    if (!company) {
        throw generateError("Company not found", 404);
    }
    return company;
};

export {
    addAuctionNote,
    addDisputeEvidence,
    addDisputeNote,
    addListingNote,
    addOrderNote,
    addReportNote,
    addSupportTicketInternalNote,
    assignSupportTicket,
    createSupportReport,
    closeOwnSupportTicket,
    createSupportTicket,
    escalateDispute,
    escalateAuction,
    escalateListing,
    escalateReport,
    getSupportAuction,
    getSupportCompany,
    getSupportDispute,
    getSupportListing,
    getSupportOrder,
    getSupportReport,
    getSupportTicket,
    getSupportUser,
    listEscalatedAuctions,
    listEscalatedListings,
    listOwnReports,
    listSupportDisputes,
    listSupportOrders,
    listSupportReports,
    listSupportTickets,
    listOwnSupportTickets,
    listSupportConversations,
    listSupportTeam,
    replySupportTicket,
    reportOrderNotReceived,
    updateOwnSupportTicketStatus,
    reviewAuctionForSupport,
    reviewListingForSupport,
    reviewSupportReport,
    updateSupportTicketStatus,
};
