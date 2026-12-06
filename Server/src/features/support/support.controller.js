import asyncWrapper from "../../middlewares/async.wrapper.js";
import generateError from "../../utils/generate.error.js";
import {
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
    listOwnSupportTickets,
    listSupportDisputes,
    listSupportOrders,
    listSupportReports,
    listSupportConversations,
    listSupportTeam,
    listSupportTickets,
    replySupportTicket,
    reviewAuctionForSupport,
    updateOwnSupportTicketStatus,
    reviewListingForSupport,
    reviewSupportReport,
    updateSupportTicketStatus,
} from "./support.service.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const requireUuid = (value, label) => {
    if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
        throw generateError(`${label} must be a valid UUID`, 400);
    }
    return value;
};

const textField = (value, label, maxLength = 5000) => {
    const text = typeof value === "string" ? value.trim() : "";
    if (!text || text.length > maxLength) {
        throw generateError(`${label} must contain 1-${maxLength} characters`, 400);
    }
    return text;
};

const createSupportTicketController = asyncWrapper(async (req, res) => {
    const data = await createSupportTicket({
        userId: req.userData.userId,
        subject: textField(req.body.subject, "subject", 200),
        description: textField(req.body.description, "description", 5000),
        orderId: req.body.orderId === undefined || req.body.orderId === null || req.body.orderId === ""
            ? undefined
            : requireUuid(req.body.orderId, "orderId"),
    });
    res.status(201).json({ success: true, data });
});

const closeOwnSupportTicketController = asyncWrapper(async (req, res) => {
    const data = await closeOwnSupportTicket({
        ticketId: req.params.ticketId,
        userId: req.userData.userId,
    });
    return res.status(200).json({ data });
});

const resolveOwnSupportTicketController = asyncWrapper(async (req, res) => {
    const data = await updateOwnSupportTicketStatus({
        ticketId: req.params.ticketId,
        userId: req.userData.userId,
        status: "RESOLVED",
    });
    return res.status(200).json({ data });
});

const listOwnSupportTicketsController = asyncWrapper(async (req, res) => {
    const data = await listOwnSupportTickets({
        userId: req.userData.userId,
        status: req.query.status,
        page: req.query.page,
        limit: req.query.limit,
    });
    res.status(200).json({ success: true, data });
});

const listSupportTicketsController = asyncWrapper(async (req, res) => {
    const data = await listSupportTickets({
        status: req.query.status,
        assigneeId: req.query.assigneeId,
        page: req.query.page,
        limit: req.query.limit,
    });
    res.status(200).json({ success: true, data });
});

const listSupportTeamController = asyncWrapper(async (req, res) => {
    const data = await listSupportTeam();
    res.status(200).json({ success: true, data });
});

const listSupportConversationsController = asyncWrapper(async (req, res) => {
    const data = await listSupportConversations({
        status: req.query.status,
        limit: req.query.limit,
    });
    return res.status(200).json({ data });
});

const getSupportTicketController = asyncWrapper(async (req, res) => {
    const data = await getSupportTicket({
        ticketId: requireUuid(req.params.ticketId, "ticketId"),
        userId: req.userData.userId,
        roles: req.userData.roles,
    });
    res.status(200).json({ success: true, data });
});

const replySupportTicketController = asyncWrapper(async (req, res) => {
    const data = await replySupportTicket({
        ticketId: requireUuid(req.params.ticketId, "ticketId"),
        userId: req.userData.userId,
        roles: req.userData.roles,
        message: textField(req.body.message, "message"),
        route: "PUBLIC",
    });
    res.status(201).json({ success: true, data });
});

const addSupportTicketInternalNoteController = asyncWrapper(async (req, res) => {
    const data = await addSupportTicketInternalNote({
        ticketId: requireUuid(req.params.ticketId, "ticketId"),
        userId: req.userData.userId,
        roles: req.userData.roles,
        message: textField(req.body.message, "message"),
    });
    res.status(201).json({ success: true, data });
});

const updateSupportTicketStatusController = asyncWrapper(async (req, res) => {
    const data = await updateSupportTicketStatus({
        ticketId: requireUuid(req.params.ticketId, "ticketId"),
        userId: req.userData.userId,
        status: req.body.status,
    });
    res.status(200).json({ success: true, data });
});

const assignSupportTicketController = asyncWrapper(async (req, res) => {
    const data = await assignSupportTicket({
        ticketId: requireUuid(req.params.ticketId, "ticketId"),
        assigneeId: requireUuid(req.body.assigneeId, "assigneeId"),
        actorId: req.userData.userId,
    });
    res.status(200).json({ success: true, data });
});

const createSupportReportController = asyncWrapper(async (req, res) => {
    const data = await createSupportReport({
        reporterId: req.userData.userId,
        resourceType: req.body.resourceType,
        resourceId: requireUuid(req.body.resourceId, "resourceId"),
        reason: textField(req.body.reason, "reason", 2000),
    });
    res.status(201).json({ success: true, data });
});

const listOwnReportsController = asyncWrapper(async (req, res) => {
    const data = await listOwnReports({
        reporterId: req.userData.userId,
        page: req.query.page,
        limit: req.query.limit,
    });
    res.status(200).json({ success: true, data });
});

const listSupportReportsController = asyncWrapper(async (req, res) => {
    const data = await listSupportReports({
        status: req.query.status,
        resourceType: req.query.resourceType,
        page: req.query.page,
        limit: req.query.limit,
    });
    res.status(200).json({ success: true, data });
});

const getSupportReportController = asyncWrapper(async (req, res) => {
    const data = await getSupportReport({
        reportId: requireUuid(req.params.reportId, "reportId"),
        userId: req.userData.userId,
        roles: req.userData.roles,
    });
    res.status(200).json({ success: true, data });
});

const reviewSupportReportController = asyncWrapper(async (req, res) => {
    const data = await reviewSupportReport({
        reportId: requireUuid(req.params.reportId, "reportId"),
        actorId: req.userData.userId,
        status: req.body.status,
        resolutionReason: req.body.resolutionReason,
    });
    res.status(200).json({ success: true, data });
});

const escalateReportController = asyncWrapper(async (req, res) => {
    const data = await escalateReport({
        reportId: requireUuid(req.params.reportId, "reportId"),
        actorId: req.userData.userId,
        reason: textField(req.body.reason, "reason", 2000),
    });
    res.status(200).json({ success: true, data });
});

const addReportNoteController = asyncWrapper(async (req, res) => {
    const data = await addReportNote({
        reportId: requireUuid(req.params.reportId, "reportId"),
        actorId: req.userData.userId,
        note: textField(req.body.note, "note"),
    });
    res.status(201).json({ success: true, data });
});

const listEscalatedListingsController = asyncWrapper(async (req, res) => {
    const data = await listEscalatedListings({ page: req.query.page, limit: req.query.limit });
    res.status(200).json({ success: true, data });
});

const getListingForSupportController = asyncWrapper(async (req, res) => {
    const data = await getSupportListing({
        listingId: requireUuid(req.params.listingId, "listingId"),
    });
    res.status(200).json({ success: true, data });
});

const reviewListingForSupportController = asyncWrapper(async (req, res) => {
    const data = await reviewListingForSupport({
        listingId: requireUuid(req.params.listingId, "listingId"),
        actorId: req.userData.userId,
        decision: req.body.decision,
        reason: req.body.reason,
    });
    res.status(200).json({ success: true, data });
});

const escalateListingController = asyncWrapper(async (req, res) => {
    const data = await escalateListing({
        listingId: requireUuid(req.params.listingId, "listingId"),
        actorId: req.userData.userId,
        reason: textField(req.body.reason, "reason", 2000),
    });
    res.status(200).json({ success: true, data });
});

const addListingNoteController = asyncWrapper(async (req, res) => {
    const data = await addListingNote({
        listingId: requireUuid(req.params.listingId, "listingId"),
        actorId: req.userData.userId,
        note: textField(req.body.note, "note"),
    });
    res.status(201).json({ success: true, data });
});

const listEscalatedAuctionsController = asyncWrapper(async (req, res) => {
    const data = await listEscalatedAuctions({ page: req.query.page, limit: req.query.limit });
    res.status(200).json({ success: true, data });
});

const getAuctionForSupportController = asyncWrapper(async (req, res) => {
    const data = await getSupportAuction({
        auctionId: requireUuid(req.params.auctionId, "auctionId"),
    });
    res.status(200).json({ success: true, data });
});

const addAuctionNoteController = asyncWrapper(async (req, res) => {
    const data = await addAuctionNote({
        auctionId: requireUuid(req.params.auctionId, "auctionId"),
        actorId: req.userData.userId,
        note: textField(req.body.note, "note"),
    });
    res.status(201).json({ success: true, data });
});

const escalateAuctionController = asyncWrapper(async (req, res) => {
    const data = await escalateAuction({
        auctionId: requireUuid(req.params.auctionId, "auctionId"),
        actorId: req.userData.userId,
        reason: textField(req.body.reason, "reason", 2000),
    });
    res.status(200).json({ success: true, data });
});

const reviewAuctionForSupportController = asyncWrapper(async (req, res) => {
    const data = await reviewAuctionForSupport({
        auctionId: requireUuid(req.params.auctionId, "auctionId"),
        actorId: req.userData.userId,
        decision: req.body.decision,
        findings: req.body.findings,
    });
    res.status(200).json({ success: true, data });
});

const listSupportOrdersController = asyncWrapper(async (req, res) => {
    const data = await listSupportOrders({
        status: req.query.status,
        q: req.query.q,
        page: req.query.page,
        limit: req.query.limit,
    });
    res.status(200).json({ success: true, data });
});

const getOrderForSupportController = asyncWrapper(async (req, res) => {
    const data = await getSupportOrder({
        orderId: requireUuid(req.params.orderId, "orderId"),
    });
    res.status(200).json({ success: true, data });
});

const addOrderNoteController = asyncWrapper(async (req, res) => {
    const data = await addOrderNote({
        orderId: requireUuid(req.params.orderId, "orderId"),
        actorId: req.userData.userId,
        note: textField(req.body.note, "note"),
    });
    res.status(201).json({ success: true, data });
});

const listSupportDisputesController = asyncWrapper(async (req, res) => {
    const data = await listSupportDisputes({
        status: req.query.status,
        page: req.query.page,
        limit: req.query.limit,
    });
    res.status(200).json({ success: true, data });
});

const getDisputeForSupportController = asyncWrapper(async (req, res) => {
    const data = await getSupportDispute({
        disputeId: requireUuid(req.params.disputeId, "disputeId"),
    });
    res.status(200).json({ success: true, data });
});

const addDisputeNoteController = asyncWrapper(async (req, res) => {
    const data = await addDisputeNote({
        disputeId: requireUuid(req.params.disputeId, "disputeId"),
        actorId: req.userData.userId,
        note: textField(req.body.note, "note"),
    });
    res.status(201).json({ success: true, data });
});

const addDisputeEvidenceController = asyncWrapper(async (req, res) => {
    const data = await addDisputeEvidence({
        disputeId: requireUuid(req.params.disputeId, "disputeId"),
        userId: req.userData.userId,
        companyId: req.userData.companyId,
        description: textField(req.body.description, "description", 2000),
        url: req.body.url,
    });
    res.status(201).json({ success: true, data });
});

const escalateDisputeController = asyncWrapper(async (req, res) => {
    const data = await escalateDispute({
        disputeId: requireUuid(req.params.disputeId, "disputeId"),
        actorId: req.userData.userId,
        reason: textField(req.body.reason, "reason", 2000),
    });
    res.status(200).json({ success: true, data });
});

const getSupportUserController = asyncWrapper(async (req, res) => {
    const data = await getSupportUser({
        userId: requireUuid(req.params.userId, "userId"),
    });
    res.status(200).json({ success: true, data });
});

const getSupportCompanyController = asyncWrapper(async (req, res) => {
    const data = await getSupportCompany({
        companyId: requireUuid(req.params.companyId, "companyId"),
    });
    res.status(200).json({ success: true, data });
});

export {
    addAuctionNoteController,
    addDisputeEvidenceController,
    addDisputeNoteController,
    addListingNoteController,
    addOrderNoteController,
    addReportNoteController,
    addSupportTicketInternalNoteController,
    assignSupportTicketController,
    createSupportReportController,
    closeOwnSupportTicketController,
    createSupportTicketController,
    escalateDisputeController,
    escalateAuctionController,
    escalateListingController,
    escalateReportController,
    getAuctionForSupportController,
    getDisputeForSupportController,
    getListingForSupportController,
    getOrderForSupportController,
    getSupportCompanyController,
    getSupportReportController,
    getSupportTicketController,
    getSupportUserController,
    listEscalatedAuctionsController,
    listEscalatedListingsController,
    listOwnReportsController,
    listSupportDisputesController,
    listSupportOrdersController,
    listSupportReportsController,
    listSupportConversationsController,
    listSupportTicketsController,
    listOwnSupportTicketsController,
    listSupportTeamController,
    replySupportTicketController,
    reviewAuctionForSupportController,
    reviewListingForSupportController,
    reviewSupportReportController,
    resolveOwnSupportTicketController,
    updateSupportTicketStatusController,
};
