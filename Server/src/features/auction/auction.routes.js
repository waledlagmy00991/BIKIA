import express from "express";
import { createAuctionController } from "./auction.controller.js";
import upload from "../../middlewares/upload.middleware.js";
import allowedTo from "../../middlewares/allowed.to.js";
import { verifyAccessToken } from "../../middlewares/verify.tokens.js";
import {
    getAuctionBidsController,
    getAuctionController,
    joinAuctionController,
    listAuctionsController,
    payAuctionWinnerController,
    placeBidController,
    requestInspectionController,
    validateAuctionStatus,
} from "./auction.lifecycle.controller.js";
import { validateAuctionCreation } from "./auction.validator.js";

const router = express.Router();
router.use(verifyAccessToken);

router.get("/", validateAuctionStatus, listAuctionsController);
router.get("/:auctionId/bids", getAuctionBidsController);
router.get("/:auctionId", getAuctionController);
router.post("/:auctionId/participants", joinAuctionController);
router.post("/:auctionId/bids", placeBidController);
router.post("/:auctionId/inspections", requestInspectionController);
router.post("/:auctionId/pay", payAuctionWinnerController);

router.post(
    "/",
    allowedTo("OWNER", "ADMIN", "SELLER"),
    upload.fields([
        { name: "images", maxCount: 10 },
        { name: "videos", maxCount: 2 },
    ]),
    validateAuctionCreation,
    createAuctionController
);

export default router;