import express from "express";
import { createAuctionController } from "./auction.controller.js";
import upload from "../../middlewares/upload.middleware.js";
import allowedTo from "../../middlewares/allowed.to.js";
import { optionalAccessToken, verifyAccessToken } from "../../middlewares/verify.tokens.js";
import {
    getAuctionBidsController,
    getAuctionController,
    decideAuctionWinnerOfferController,
    joinAuctionController,
    listAuctionsController,
    listMyAuctionsController,
    payAuctionWinnerController,
    quoteAuctionPaymentController,
    placeBidController,
    requestInspectionController,
    validateAuctionStatus,
} from "./auction.lifecycle.controller.js";
import { validateAuctionCreation } from "./auction.validator.js";

const router = express.Router();

router.get("/", validateAuctionStatus, listAuctionsController);
router.get(
    "/mine",
    verifyAccessToken,
    allowedTo("OWNER", "ADMIN", "SELLER"),
    validateAuctionStatus,
    listMyAuctionsController
);
router.get("/:auctionId/bids", getAuctionBidsController);
router.get("/:auctionId", optionalAccessToken, getAuctionController);
router.post("/:auctionId/participants", verifyAccessToken, joinAuctionController);
router.post("/:auctionId/bids", verifyAccessToken, placeBidController);
router.post("/:auctionId/inspections", verifyAccessToken, requestInspectionController);
router.post("/:auctionId/pay", verifyAccessToken, payAuctionWinnerController);
router.get("/:auctionId/pay-quote", verifyAccessToken, quoteAuctionPaymentController);
router.post(
    "/:auctionId/seller-decision",
    verifyAccessToken,
    allowedTo("OWNER", "ADMIN"),
    decideAuctionWinnerOfferController
);

router.post(
    "/",
    verifyAccessToken,
    allowedTo("OWNER", "ADMIN", "SELLER"),
    upload.fields([
        { name: "images", maxCount: 10 },
        { name: "videos", maxCount: 2 },
    ]),
    validateAuctionCreation,
    createAuctionController
);

export default router;