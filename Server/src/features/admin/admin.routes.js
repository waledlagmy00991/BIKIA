import { Router } from "express";
import { verifyAccessToken } from "../../middlewares/verify.tokens.js";
import allowedTo from "../../middlewares/allowed.to.js";
import materialCategoryRoutes from "./category/material.category.routes.js";
import {
    assignInspectionController,
    cancelAuctionController,
    dashboardController,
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
    listPlatformShippingController,
    listPurchaseRequestsController,
    listShippingRatesController,
    listUsersController,
    listWalletTransactionsController,
    listWalletsController,
    deleteNotificationController,
    markNotificationReadController,
    markAllNotificationsReadController,
    removeListingController,
    resolveDisputeController,
    reviewCompanyController,
    reviewListingController,
    updateInspectionReportController,
    updateUserStatusController,
    upsertShippingRateController,
} from "./site.admin.controller.js";

const router = Router();

router.use(verifyAccessToken);

const staff = allowedTo("SITE_ADMIN", "SUPPORT_TEAM");
const adminOnly = allowedTo("SITE_ADMIN");
router.use(staff);

// Management routes shared by site admins and the support team.
router.get("/dashboard", staff, dashboardController);

router.get("/users", staff, listUsersController);
router.get("/users/:userId", staff, getUserController);
router.patch("/users/:userId/status", staff, updateUserStatusController);

router.get("/companies", staff, listCompaniesController);
router.get("/companies/:companyId", staff, getCompanyController);
router.get("/companies/:companyId/documents/:documentId", staff, getAdminCompanyDocumentController);
router.patch("/companies/:companyId/verification", staff, reviewCompanyController);

router.get("/listings", staff, listListingsController);
router.get("/listings/:listingId", staff, getListingController);
router.patch("/listings/:listingId/review", adminOnly, reviewListingController);
router.post("/listings/:listingId/review", adminOnly, reviewListingController);
router.post("/listings/:listingId/remove", staff, removeListingController);

router.get("/auctions", staff, listAuctionsController);
router.post("/auctions/:auctionId/cancel", adminOnly, cancelAuctionController);

router.get("/orders", staff, listOrdersController);
router.get("/orders/:orderId", staff, getOrderController);
router.get("/purchase-requests", staff, listPurchaseRequestsController);
router.get("/disputes", staff, listDisputesController);
router.get("/shipping/orders", staff, listPlatformShippingController);
router.get("/shipping/rates", staff, listShippingRatesController);
router.put("/shipping/rates/:country", adminOnly, upsertShippingRateController);

router.get("/notifications", staff, listNotificationsController);
router.patch("/notifications/read-all", staff, markAllNotificationsReadController);
router.patch("/notifications/:notificationId/read", staff, markNotificationReadController);
router.delete("/notifications/:notificationId", staff, deleteNotificationController);

// Sensitive routes stay limited to site admins.
router.post("/disputes/:disputeId/resolve", adminOnly, resolveDisputeController);
router.get("/finance", adminOnly, financeController);

router.get("/wallets", adminOnly, listWalletsController);
router.get("/wallet-transactions", adminOnly, listWalletTransactionsController);
router.get("/audit-logs", adminOnly, listAuditLogsController);

router.get("/inspections", staff, listInspectionsController);
router.patch("/inspections/:inspectionId/assign", adminOnly, assignInspectionController);
router.patch("/inspections/:inspectionId/report", adminOnly, updateInspectionReportController);

router.use("/categories", adminOnly, materialCategoryRoutes);

export default router;
