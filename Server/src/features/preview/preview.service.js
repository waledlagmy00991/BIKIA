import { prisma } from "../../config/db.js";
import generateError from "../../utils/generate.error.js";
import uploadToCloudinary from "../../utils/upload.to.cloudinary.js";
import { getPlatformWallet, rejectPlatformCompany } from "../auction/platform.company.service.js";
import { debitAvailableWallet, creditAvailableWallet } from "../auction/wallet.ledger.service.js";
import { INSPECTION_FEE_BAME } from "../auction/auction.lifecycle.service.js";
import { notifyRoleUsers, notifyUser } from "../notifications/user.notification.service.js";
import { notifySiteAdmins } from "../admin/admin.audit.service.js";
import { emitTicketMessage } from "../../socket/io.registry.js";

const PREVIEW_VIDEO_MESSAGE = (title, url) =>
    `Preview video for "${title}" is ready.\n\n${url}`;

const requireActiveCompanyMember = async (tx, { userId, companyId }) => {
    await rejectPlatformCompany(tx, companyId);

    const user = await tx.user.findUnique({
        where: { id: userId },
        include: {
            roles: { select: { name: true } },
            company: {
                select: {
                    id: true,
                    verificationStatus: true,
                    isPlatformAccount: true,
                },
            },
        },
    });

    if (
        !user ||
        user.status !== "ACTIVE" ||
        user.companyId !== companyId ||
        !user.company ||
        user.company.id !== companyId ||
        user.company.isPlatformAccount
    ) {
        throw generateError("An active member of this company is required", 403);
    }

    return user;
};

const resolvePreviewTarget = async (tx, { listingId, auctionId }) => {
    if (auctionId) {
        const auction = await tx.auction.findUnique({
            where: { id: auctionId },
            include: { listing: true },
        });
        if (!auction) {
            throw generateError("Auction not found", 404);
        }
        return { listing: auction.listing, auction };
    }

    if (!listingId) {
        throw generateError("listingId or auctionId is required", 400);
    }

    const listing = await tx.listing.findUnique({ where: { id: listingId } });
    if (!listing) {
        throw generateError("Listing not found", 404);
    }
    return { listing, auction: null };
};

const requestPreview = async ({ listingId, auctionId, userId, companyId, db = prisma, now = new Date() }) =>
    db.$transaction(async (tx) => {
        const user = await requireActiveCompanyMember(tx, { userId, companyId });
        const { listing, auction } = await resolvePreviewTarget(tx, { listingId, auctionId });

        if (listing.status !== "PUBLISHED") {
            throw generateError("This listing is not available for preview", 409);
        }

        if (listing.companyId === companyId) {
            throw generateError("You cannot request a preview for your own listing", 403);
        }

        if (
            auction &&
            (!["SCHEDULED", "ACTIVE"].includes(auction.status) ||
                (auction.endsAt && auction.endsAt <= now))
        ) {
            throw generateError("This auction is not accepting preview requests", 409);
        }

        const existing = await tx.inspectionRequest.findFirst({
            where: {
                listingId: listing.id,
                requestedById: user.id,
            },
            select: { id: true },
        });
        if (existing) {
            throw generateError("You already requested a preview for this listing", 409);
        }

        const { company: platformCompany } = await getPlatformWallet(tx);

        const request = await tx.inspectionRequest.create({
            data: {
                listingId: listing.id,
                auctionId: auction?.id ?? null,
                requestedById: user.id,
                companyId,
                serviceFee: INSPECTION_FEE_BAME,
                paymentStatus: "PENDING",
            },
        });

        await debitAvailableWallet(tx, {
            companyId,
            amount: INSPECTION_FEE_BAME,
            type: "INSPECTION_FEE_DEBIT",
            idempotencyKey: `preview:${request.id}:requester-debit`,
            description: "Preview video service fee",
            actorUserId: user.id,
            inspectionRequestId: request.id,
        });

        await creditAvailableWallet(tx, {
            companyId: platformCompany.id,
            amount: INSPECTION_FEE_BAME,
            type: "INSPECTION_FEE_CREDIT",
            idempotencyKey: `preview:${request.id}:platform-credit`,
            description: "Preview video service fee",
            actorUserId: user.id,
            inspectionRequestId: request.id,
        });

        const paid = await tx.inspectionRequest.update({
            where: { id: request.id },
            data: {
                paymentStatus: "PAID",
                paidAt: now,
                paymentReference: `wallet:${request.id}`,
            },
        });

        await notifyUser(tx, user.id, {
            eventKey: `preview-request-paid:${request.id}`,
            type: "PREVIEW_REQUEST_PAID",
            message: `Your preview request for "${listing.title}" was submitted and paid.`,
            resourceType: "Listing",
            resourceId: listing.id,
        });
        await notifyRoleUsers(tx, ["SUPPORT_TEAM"], {
            eventKey: `preview-request-created:${request.id}`,
            type: "PREVIEW_REQUEST_CREATED",
            message: `A paid preview request was submitted for "${listing.title}".`,
            resourceType: "InspectionRequest",
            resourceId: request.id,
        });
        await notifySiteAdmins(tx, {
            eventKey: `preview-request-created:${request.id}`,
            type: "PREVIEW_REQUEST_CREATED",
            message: `A paid preview request was submitted for "${listing.title}".`,
            resourceType: "InspectionRequest",
            resourceId: request.id,
        });

        return paid;
    });

const listMyPreviews = async ({ userId, db = prisma }) =>
    db.inspectionRequest.findMany({
        where: { requestedById: userId, listingId: { not: null } },
        orderBy: { createdAt: "desc" },
        take: 50,
        include: {
            listing: {
                select: {
                    id: true,
                    title: true,
                    status: true,
                    unit: true,
                    price: true,
                    salesMethod: true,
                },
            },
            auction: { select: { id: true, status: true, endsAt: true } },
        },
    });

const PREVIEW_REQUEST_INCLUDE = {
    listing: {
        select: {
            id: true,
            title: true,
            status: true,
            unit: true,
            price: true,
            salesMethod: true,
            companyId: true,
            company: { select: { id: true, name: true } },
            auction: { select: { id: true, status: true, endsAt: true } },
            media: {
                where: { type: "IMAGE" },
                orderBy: { displayOrder: "asc" },
                take: 1,
                select: { url: true },
            },
        },
    },
    auction: { select: { id: true, status: true, endsAt: true } },
    requester: { select: { id: true, name: true, email: true } },
};

const mapPreviewRequest = (request) => ({
    id: request.id,
    paymentStatus: request.paymentStatus,
    status: request.status,
    previewDeliveredAt: request.previewDeliveredAt,
    previewVideoUrl: request.previewVideoUrl,
    createdAt: request.createdAt,
    requester: request.requester,
});

const getPreviewListing = async ({ listingId, db = prisma }) => {
    const listing = await db.listing.findUnique({
        where: { id: listingId },
        select: PREVIEW_REQUEST_INCLUDE.listing.select,
    });
    if (!listing) {
        throw generateError("Listing not found", 404);
    }

    const requests = await db.inspectionRequest.findMany({
        where: { listingId },
        orderBy: { createdAt: "desc" },
        include: {
            auction: PREVIEW_REQUEST_INCLUDE.auction,
            requester: PREVIEW_REQUEST_INCLUDE.requester,
        },
    });

    return {
        listing,
        auction: listing.auction ?? requests.find((r) => r.auction)?.auction ?? null,
        requests: requests.map(mapPreviewRequest),
    };
};

const listPreviewRequests = async ({ db = prisma } = {}) => {
    const requests = await db.inspectionRequest.findMany({
        where: { listingId: { not: null } },
        orderBy: { createdAt: "desc" },
        include: PREVIEW_REQUEST_INCLUDE,
    });

    const groups = new Map();
    for (const request of requests) {
        if (!request.listing) continue;
        const key = request.listingId;
        if (!groups.has(key)) {
            groups.set(key, {
                listing: request.listing,
                auction: request.auction ?? request.listing.auction ?? null,
                requests: [],
            });
        }
        groups.get(key).requests.push(mapPreviewRequest(request));
    }

    return [...groups.values()].sort(
        (a, b) =>
            new Date(b.requests[0].createdAt) - new Date(a.requests[0].createdAt)
    );
};

const uploadPreviewVideo = async ({ listingId, requestId, file, actorUserId, db = prisma }) => {
    if (!file?.buffer) {
        throw generateError("A video file is required", 400);
    }

    let listing;
    let pending;

    if (requestId) {
        const request = await db.inspectionRequest.findUnique({
            where: { id: requestId },
            include: {
                listing: { select: { id: true, title: true } },
                requester: { select: { id: true, name: true, email: true } },
            },
        });
        if (!request?.listing) {
            throw generateError("Preview request not found", 404);
        }
        if (request.paymentStatus !== "PAID") {
            throw generateError("This preview request is not paid yet", 409);
        }
        if (request.previewDeliveredAt) {
            throw generateError("The preview was already delivered for this request", 409);
        }
        listing = request.listing;
        pending = [request];
    } else {
        listing = await db.listing.findUnique({
            where: { id: listingId },
            select: { id: true, title: true },
        });
        if (!listing) {
            throw generateError("Listing not found", 404);
        }

        pending = await db.inspectionRequest.findMany({
            where: {
                listingId,
                paymentStatus: "PAID",
                previewDeliveredAt: null,
            },
            include: { requester: { select: { id: true, name: true, email: true } } },
        });
        if (pending.length === 0) {
            throw generateError("No paid preview requests are waiting for this listing", 404);
        }
    }

    const upload = await uploadToCloudinary(file, "Bikia/previews");
    const videoUrl = upload.url;
    const now = new Date();
    const message = PREVIEW_VIDEO_MESSAGE(listing.title, videoUrl);

    const delivered = await db.$transaction(async (tx) => {
        const results = [];
        for (const request of pending) {
            const existingChat = await tx.supportTicket.findFirst({
                where: {
                    userId: request.requestedById,
                    subject: "Support chat",
                    status: { in: ["OPEN", "IN_PROGRESS", "WAITING_FOR_USER"] },
                },
                orderBy: { createdAt: "desc" },
                select: { id: true },
            });

            let ticketId = existingChat?.id ?? null;
            if (!ticketId) {
                const ticket = await tx.supportTicket.create({
                    data: {
                        userId: request.requestedById,
                        subject: `Preview video — ${listing.title}`,
                        description: message,
                    },
                });
                ticketId = ticket.id;
            }

            const chatMessage = await tx.supportTicketMessage.create({
                data: {
                    ticketId,
                    senderId: actorUserId,
                    message,
                    isInternal: false,
                },
            });
            await tx.inspectionRequest.update({
                where: { id: request.id },
                data: {
                    status: "COMPLETED",
                    completedAt: now,
                    previewVideoUrl: videoUrl,
                    previewVideoPublicId: upload.public_id ?? null,
                    previewDeliveredAt: now,
                    previewTicketId: ticketId,
                },
            });
            await notifyUser(tx, request.requestedById, {
                eventKey: `preview-video:${request.id}`,
                type: "PREVIEW_VIDEO_READY",
                message: `The preview video for "${listing.title}" is ready in your support chat.`,
                resourceType: "SupportTicket",
                resourceId: ticketId,
            });
            results.push({ requestId: request.id, ticketId, message: chatMessage });
        }
        return results;
    });

    for (const delivery of delivered) {
        emitTicketMessage({ ticketId: delivery.ticketId, message: delivery.message });
    }

    return { delivered: delivered.length, videoUrl, deliveries: delivered };
};

export {
    getPreviewListing,
    listMyPreviews,
    listPreviewRequests,
    requestPreview,
    uploadPreviewVideo,
};
