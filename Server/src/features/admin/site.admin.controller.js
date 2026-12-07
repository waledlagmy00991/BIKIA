import asyncWrapper from "../../middlewares/async.wrapper.js";
import generateError from "../../utils/generate.error.js";
import { getCompanyVerificationDocument } from "../auth/companyVerification/company.verification.document.service.js";
import {
    assignInspection,
    cancelAdminAuction,
    deleteAdminNotification,
    getAdminCompany,
    getAdminDashboard,
    getAdminFinance,
    getAdminListing,
    getAdminOrder,
    getAdminUser,
    listAdminAuditLogs,
    listAdminAuctions,
    listAdminCompanies,
    listAdminDisputes,
    listAdminListings,
    listAdminNotifications,
    listAdminOrders,
    listAdminPurchaseRequests,
    listAdminUsers,
    listAdminWallets,
    listPlatformShippingOrders,
    listShippingRates,
    listInspectionRequests,
    listWalletTransactions,
    markAdminNotificationRead,
    markAllAdminNotificationsRead,
    removeAdminListing,
    resolveAdminDispute,
    reviewCompanyVerification,
    reviewListing,
    updateAdminUserStatus,
    updateInspectionReport,
    upsertShippingRate,
} from "./site.admin.service.js";

const enumValue = (value, allowed, label) => {
    if (value !== undefined && !allowed.has(value)) {
        throw generateError(`Invalid ${label}`, 400);
    }
    return value;
};

const trimmedQuery = (value) => typeof value === "string" ? value.trim() : undefined;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const requireUuid = (value, label) => {
    if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
        throw generateError(`${label} must be a valid UUID`, 400);
    }
    return value;
};

const dashboardController = asyncWrapper(async (req, res) => {
    const data = await getAdminDashboard();
    res.status(200).json({ success: true, data });
});

const financeController = asyncWrapper(async (req, res) => {
    const data = await getAdminFinance();
    res.status(200).json({ success: true, data });
});

const listUsersController = asyncWrapper(async (req, res) => {
    const status = enumValue(req.query.status, new Set(["PENDING", "ACTIVE", "INACTIVE"]), "user status");
    const role = enumValue(
        req.query.role,
        new Set(["BUYER", "SELLER", "ADMIN", "OWNER", "SUPPORT_TEAM", "SITE_ADMIN"]),
        "user role"
    );
    const data = await listAdminUsers({
        q: trimmedQuery(req.query.q),
        status,
        role,
        page: req.query.page,
        limit: req.query.limit,
    });
    res.status(200).json({ success: true, data });
});

const getUserController = asyncWrapper(async (req, res) => {
    const data = await getAdminUser({ userId: requireUuid(req.params.userId, "userId") });
    res.status(200).json({ success: true, data });
});

const updateUserStatusController = asyncWrapper(async (req, res) => {
    const data = await updateAdminUserStatus({
        targetUserId: requireUuid(req.params.userId, "userId"),
        actorId: req.userData.userId,
        status: req.body.status,
    });
    res.status(200).json({ success: true, data });
});

const listCompaniesController = asyncWrapper(async (req, res) => {
    const verificationStatus = enumValue(
        req.query.verificationStatus,
        new Set(["NOT_SUBMITTED", "PENDING", "VERIFIED", "REJECTED"]),
        "company verification status"
    );
    const data = await listAdminCompanies({
        q: trimmedQuery(req.query.q),
        verificationStatus,
        page: req.query.page,
        limit: req.query.limit,
    });
    res.status(200).json({ success: true, data });
});

const getCompanyController = asyncWrapper(async (req, res) => {
    const data = await getAdminCompany({ companyId: requireUuid(req.params.companyId, "companyId") });
    res.status(200).json({ success: true, data });
});

const getAdminCompanyDocumentController = asyncWrapper(async (req, res) => {
    const { buffer, contentType, contentDisposition } =
        await getCompanyVerificationDocument({
            companyId: requireUuid(req.params.companyId, "companyId"),
            documentId: requireUuid(req.params.documentId, "documentId"),
            disposition: req.query.disposition,
        });
    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", contentDisposition);
    res.setHeader("Cache-Control", "private, no-store");
    res.send(buffer);
});

const reviewCompanyController = asyncWrapper(async (req, res) => {
    const data = await reviewCompanyVerification({
        companyId: requireUuid(req.params.companyId, "companyId"),
        actorId: req.userData.userId,
        decision: req.body.decision,
        reason: req.body.reason,
    });
    res.status(200).json({ success: true, data });
});

const listListingsController = asyncWrapper(async (req, res) => {
    const status = enumValue(
        req.query.status,
        new Set(["DRAFT", "PENDING_AI_REVIEW", "PENDING_MANUAL_REVIEW", "PUBLISHED", "REJECTED", "PAUSED", "SOLD", "ARCHIVED"]),
        "listing status"
    );
    const salesMethod = enumValue(req.query.salesMethod, new Set(["FIXED_PRICE", "AUCTION"]), "sales method");
    const data = await listAdminListings({
        q: trimmedQuery(req.query.q),
        status,
        salesMethod,
        page: req.query.page,
        limit: req.query.limit,
    });
    res.status(200).json({ success: true, data });
});

const getListingController = asyncWrapper(async (req, res) => {
    const data = await getAdminListing({ listingId: requireUuid(req.params.listingId, "listingId") });
    res.status(200).json({ success: true, data });
});

const reviewListingController = asyncWrapper(async (req, res) => {
    const data = await reviewListing({
        listingId: requireUuid(req.params.listingId, "listingId"),
        actorId: req.userData.userId,
        decision: req.body.decision,
        reason: req.body.reason,
    });
    res.status(200).json({ success: true, data });
});

const listAuctionsController = asyncWrapper(async (req, res) => {
    const status = enumValue(
        req.query.status,
        new Set(["SCHEDULED", "ACTIVE", "ENDED", "AWAITING_WINNER_PAYMENT", "OFFERED_TO_SECOND_BIDDER", "SOLD", "NO_SALE", "CANCELLED"]),
        "auction status"
    );
    const data = await listAdminAuctions({
        status,
        page: req.query.page,
        limit: req.query.limit,
    });
    res.status(200).json({ success: true, data });
});

const cancelAuctionController = asyncWrapper(async (req, res) => {
    const data = await cancelAdminAuction({
        auctionId: requireUuid(req.params.auctionId, "auctionId"),
        actorId: req.userData.userId,
        reason: req.body.reason,
    });
    res.status(200).json({ success: true, data });
});

const listPurchaseRequestsController = asyncWrapper(async (req, res) => {
    const status = enumValue(
        req.query.status,
        new Set(["PENDING", "APPROVED", "PAID", "REJECTED", "CANCELLED", "EXPIRED", "PRICE_CHANGE_PENDING"]),
        "purchase request status"
    );
    const data = await listAdminPurchaseRequests({
        status,
        q: trimmedQuery(req.query.q),
        page: req.query.page,
        limit: req.query.limit,
    });
    res.status(200).json({ success: true, data });
});

const removeListingController = asyncWrapper(async (req, res) => {
    const data = await removeAdminListing({
        listingId: requireUuid(req.params.listingId, "listingId"),
        actorId: req.userData.userId,
        reason: req.body.reason,
    });
    res.status(200).json({ success: true, data });
});

const listOrdersController = asyncWrapper(async (req, res) => {
    const status = enumValue(
        req.query.status,
        new Set(["AWAITING_PAYMENT", "ESCROW", "DISPUTED", "COMPLETED", "REFUNDED", "CANCELLED"]),
        "order status"
    );
    const data = await listAdminOrders({
        status,
        page: req.query.page,
        limit: req.query.limit,
    });
    res.status(200).json({ success: true, data });
});

const getOrderController = asyncWrapper(async (req, res) => {
    const data = await getAdminOrder({ orderId: requireUuid(req.params.orderId, "orderId") });
    res.status(200).json({ success: true, data });
});

const listPlatformShippingController = asyncWrapper(async (req, res) => {
    const data = await listPlatformShippingOrders({
        shippingStatus: enumValue(
            req.query.shippingStatus,
            new Set(["NOT_STARTED", "PROCESSING", "SHIPPED", "DELIVERED"]),
            "shipping status"
        ),
        page: req.query.page,
        limit: req.query.limit,
    });
    res.status(200).json({ success: true, data });
});

const listShippingRatesController = asyncWrapper(async (req, res) => {
    const data = await listShippingRates();
    res.status(200).json({ success: true, data });
});

const upsertShippingRateController = asyncWrapper(async (req, res) => {
    const data = await upsertShippingRate({
        country: req.params.country,
        fee: req.body?.fee,
    });
    res.status(200).json({ success: true, data });
});

const listDisputesController = asyncWrapper(async (req, res) => {
    const status = enumValue(req.query.status, new Set(["OPEN", "RESOLVED"]), "dispute status");
    const data = await listAdminDisputes({
        status,
        page: req.query.page,
        limit: req.query.limit,
    });
    res.status(200).json({ success: true, data });
});

const resolveDisputeController = asyncWrapper(async (req, res) => {
    const data = await resolveAdminDispute({
        disputeId: requireUuid(req.params.disputeId, "disputeId"),
        actorId: req.userData.userId,
        resolution: req.body.resolution,
        reason: req.body.reason,
    });
    res.status(200).json({ success: true, data });
});

const listWalletsController = asyncWrapper(async (req, res) => {
    const data = await listAdminWallets({
        q: trimmedQuery(req.query.q),
        page: req.query.page,
        limit: req.query.limit,
    });
    res.status(200).json({ success: true, data });
});

const listWalletTransactionsController = asyncWrapper(async (req, res) => {
    const type = enumValue(
        req.query.type,
        new Set([
            "PURCHASE_CREDIT",
            "PURCHASE_REFUND",
            "DEPOSIT_PAYMENT",
            "DEPOSIT_REFUND",
            "ADMIN_CREDIT",
            "ADMIN_DEBIT",
            "AUCTION_PAYMENT",
            "ESCROW_LOCK",
            "ESCROW_RELEASE",
            "ESCROW_REFUND",
            "DEPOSIT_RELEASE",
            "DEPOSIT_FORFEITURE",
            "INSPECTION_FEE_DEBIT",
            "INSPECTION_FEE_CREDIT",
            "PLATFORM_FEE",
            "TRANSFER_SENT",
            "TRANSFER_RECEIVED",
            "TRANSFER_FEE",
        ]),
        "wallet transaction type"
    );
    const data = await listWalletTransactions({
        companyId: req.query.companyId === undefined
            ? undefined
            : requireUuid(req.query.companyId, "companyId"),
        type,
        page: req.query.page,
        limit: req.query.limit,
    });
    res.status(200).json({ success: true, data });
});

const listAuditLogsController = asyncWrapper(async (req, res) => {
    const data = await listAdminAuditLogs({
        action: trimmedQuery(req.query.action),
        resourceType: trimmedQuery(req.query.resourceType),
        page: req.query.page,
        limit: req.query.limit,
    });
    res.status(200).json({ success: true, data });
});

const listNotificationsController = asyncWrapper(async (req, res) => {
    const unreadOnly = req.query.unreadOnly === "true";
    const data = await listAdminNotifications({
        userId: req.userData.userId,
        unreadOnly,
        page: req.query.page,
        limit: req.query.limit,
    });
    res.status(200).json({ success: true, data });
});

const markNotificationReadController = asyncWrapper(async (req, res) => {
    const data = await markAdminNotificationRead({
        notificationId: requireUuid(req.params.notificationId, "notificationId"),
        userId: req.userData.userId,
    });
    res.status(200).json({ success: true, data });
});

const markAllNotificationsReadController = asyncWrapper(async (req, res) => {
    const data = await markAllAdminNotificationsRead({ userId: req.userData.userId });
    res.status(200).json({ success: true, data });
});

const deleteNotificationController = asyncWrapper(async (req, res) => {
    const data = await deleteAdminNotification({
        notificationId: requireUuid(req.params.notificationId, "notificationId"),
        userId: req.userData.userId,
    });
    res.status(200).json({ success: true, data });
});

const listInspectionsController = asyncWrapper(async (req, res) => {
    const status = enumValue(
        req.query.status,
        new Set(["PENDING", "ASSIGNED", "IN_PROGRESS", "COMPLETED", "CANCELLED"]),
        "inspection status"
    );
    const data = await listInspectionRequests({
        status,
        page: req.query.page,
        limit: req.query.limit,
    });
    res.status(200).json({ success: true, data });
});

const assignInspectionController = asyncWrapper(async (req, res) => {
    const { assigneeId, scheduledAt } = req.body;
    if (
        typeof assigneeId !== "string" ||
        (scheduledAt !== undefined &&
            (typeof scheduledAt !== "string" || Number.isNaN(Date.parse(scheduledAt))))
    ) {
        throw generateError("A valid assigneeId and optional scheduledAt are required", 400);
    }
    const data = await assignInspection({
        inspectionId: requireUuid(req.params.inspectionId, "inspectionId"),
        assigneeId,
        actorId: req.userData.userId,
        scheduledAt,
    });
    res.status(200).json({ success: true, data });
});

const updateInspectionReportController = asyncWrapper(async (req, res) => {
    const result = typeof req.body.result === "string" ? req.body.result.trim() : "";
    if (!result || result.length > 10000) {
        throw generateError("Inspection result must contain 1-10000 characters", 400);
    }
    if (
        req.body.internalNotes !== undefined &&
        (typeof req.body.internalNotes !== "string" || req.body.internalNotes.length > 10000)
    ) {
        throw generateError("internalNotes must be a string of at most 10000 characters", 400);
    }

    const data = await updateInspectionReport({
        inspectionId: requireUuid(req.params.inspectionId, "inspectionId"),
        actorId: req.userData.userId,
        result,
        internalNotes: req.body.internalNotes,
    });
    res.status(200).json({ success: true, data });
});

export {
    assignInspectionController,
    cancelAuctionController,
    dashboardController,
    deleteNotificationController,
    financeController,
    getAdminCompanyDocumentController,
    getCompanyController,
    getListingController,
    getOrderController,
    getUserController,
    listAuditLogsController,
    listAuctionsController,
    listCompaniesController,
    listDisputesController,
    listInspectionsController,
    listListingsController,
    listNotificationsController,
    listOrdersController,
    listPurchaseRequestsController,
    listPlatformShippingController,
    listShippingRatesController,
    listUsersController,
    listWalletTransactionsController,
    listWalletsController,
    markAllNotificationsReadController,
    markNotificationReadController,
    removeListingController,
    resolveDisputeController,
    reviewCompanyController,
    reviewListingController,
    updateInspectionReportController,
    updateUserStatusController,
    upsertShippingRateController,
};
