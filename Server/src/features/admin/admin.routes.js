import { Router } from "express";
import { verifyAccessToken } from "../../middlewares/verify.tokens.js";
import allowedTo from "../../middlewares/allowed.to.js";
import materialCategoryRoutes from "./category/material.category.routes.js";
import {
    assignInspectionController,
    cancelAuctionController,
    dashboardController,
    financeController,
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
    listUsersController,
    listWalletTransactionsController,
    listWalletsController,
    deleteNotificationController,
    markNotificationReadController,
    markAllNotificationsReadController,
    resolveDisputeController,
    reviewCompanyController,
    reviewListingController,
    updateInspectionReportController,
    updateUserStatusController,
} from "./site.admin.controller.js";

const router = Router();

router.use(verifyAccessToken, allowedTo("SITE_ADMIN"));

router.get("/dashboard", dashboardController);
router.get("/finance", financeController);

router.get("/users", listUsersController);
router.get("/users/:userId", getUserController);
router.patch("/users/:userId/status", updateUserStatusController);

router.get("/companies", listCompaniesController);
router.get("/companies/:companyId", getCompanyController);
router.patch("/companies/:companyId/verification", reviewCompanyController);

router.get("/listings", listListingsController);
router.get("/listings/:listingId", getListingController);
router.patch("/listings/:listingId/review", reviewListingController);

router.get("/auctions", listAuctionsController);
router.post("/auctions/:auctionId/cancel", cancelAuctionController);

router.get("/orders", listOrdersController);
router.get("/orders/:orderId", getOrderController);
router.get("/disputes", listDisputesController);
router.post("/disputes/:disputeId/resolve", resolveDisputeController);

router.get("/wallets", listWalletsController);
router.get("/wallet-transactions", listWalletTransactionsController);
router.get("/audit-logs", listAuditLogsController);
router.get("/notifications", listNotificationsController);
router.patch("/notifications/read-all", markAllNotificationsReadController);
router.patch("/notifications/:notificationId/read", markNotificationReadController);
router.delete("/notifications/:notificationId", deleteNotificationController);

router.get("/inspections", listInspectionsController);
router.patch("/inspections/:inspectionId/assign", assignInspectionController);
router.patch("/inspections/:inspectionId/report", updateInspectionReportController);

router.use("/categories", materialCategoryRoutes);

export default router;
