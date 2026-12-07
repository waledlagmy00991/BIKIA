import { Router } from "express";
import { verifyAccessToken } from "../../middlewares/verify.tokens.js";
import allowedTo from "../../middlewares/allowed.to.js";
import {
    addAuctionNoteController,
    addDisputeEvidenceController,
    addDisputeNoteController,
    addListingNoteController,
    addOrderNoteController,
    addReportNoteController,
    assignSupportTicketController,
    escalateAuctionController,
    createSupportReportController,
    closeOwnSupportTicketController,
    createSupportTicketController,
    escalateDisputeController,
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
    resolveOwnSupportTicketController,
    reviewAuctionForSupportController,
    reviewListingForSupportController,
    reviewSupportReportController,
    updateSupportTicketStatusController,
    addSupportTicketInternalNoteController,
} from "./support.controller.js";

import {
    listInterestRequestsController,
    reviewInterestRequestController,
} from "../interests/interest.controller.js";

const router = Router();
router.use(verifyAccessToken);

router.post("/tickets", createSupportTicketController);
router.get("/tickets", listOwnSupportTicketsController);
router.post("/reports", createSupportReportController);
router.get("/reports/own", listOwnReportsController);
router.get("/reports/:reportId", getSupportReportController);
router.post("/disputes/:disputeId/evidence", addDisputeEvidenceController);

const staffOnly = allowedTo("SUPPORT_TEAM", "SITE_ADMIN");
router.get("/tickets/conversations", staffOnly, listSupportConversationsController);
router.get("/tickets/manage", staffOnly, listSupportTicketsController);

router.get("/tickets/:ticketId", getSupportTicketController);
router.post("/tickets/:ticketId/messages", replySupportTicketController);
router.post("/tickets/:ticketId/close", closeOwnSupportTicketController);
router.post("/tickets/:ticketId/resolve", resolveOwnSupportTicketController);

const staffRouter = Router();
staffRouter.use(allowedTo("SUPPORT_TEAM", "SITE_ADMIN"));

staffRouter.get("/team", listSupportTeamController);
staffRouter.patch("/tickets/:ticketId/status", updateSupportTicketStatusController);
staffRouter.patch("/tickets/:ticketId/assign", assignSupportTicketController);
staffRouter.post("/tickets/:ticketId/reply", replySupportTicketController);
staffRouter.post("/tickets/:ticketId/internal-notes", addSupportTicketInternalNoteController);

staffRouter.get("/listings", listEscalatedListingsController);
staffRouter.get("/listings/:listingId", getListingForSupportController);
staffRouter.patch("/listings/:listingId/review", reviewListingForSupportController);
staffRouter.post("/listings/:listingId/escalate", escalateListingController);
staffRouter.post("/listings/:listingId/notes", addListingNoteController);

staffRouter.get("/auctions", listEscalatedAuctionsController);
staffRouter.get("/auctions/:auctionId", getAuctionForSupportController);
staffRouter.patch("/auctions/:auctionId/review", reviewAuctionForSupportController);
staffRouter.post("/auctions/:auctionId/notes", addAuctionNoteController);
staffRouter.post("/auctions/:auctionId/escalate", escalateAuctionController);

staffRouter.get("/orders", listSupportOrdersController);
staffRouter.get("/orders/:orderId", getOrderForSupportController);
staffRouter.post("/orders/:orderId/notes", addOrderNoteController);

staffRouter.get("/disputes", listSupportDisputesController);
staffRouter.get("/disputes/:disputeId", getDisputeForSupportController);
staffRouter.post("/disputes/:disputeId/notes", addDisputeNoteController);
staffRouter.post("/disputes/:disputeId/escalate", escalateDisputeController);

staffRouter.get("/reports", listSupportReportsController);
staffRouter.patch("/reports/:reportId/review", reviewSupportReportController);
staffRouter.post("/reports/:reportId/escalate", escalateReportController);
staffRouter.post("/reports/:reportId/notes", addReportNoteController);

staffRouter.get("/interest-requests", listInterestRequestsController);
staffRouter.post("/interest-requests/:id/review", reviewInterestRequestController);

staffRouter.get("/users/:userId", getSupportUserController);
staffRouter.get("/companies/:companyId", getSupportCompanyController);

router.use(staffRouter);

export default router;
