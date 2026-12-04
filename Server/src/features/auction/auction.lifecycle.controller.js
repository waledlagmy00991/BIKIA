import asyncWrapper from "../../middlewares/async.wrapper.js";
import generateError from "../../utils/generate.error.js";
import {
    getAuctionBids,
    getAuctionDetails,
    joinAuction,
    listAuctions,
    payAuctionWinner,
    placeBid,
    requestInspection,
} from "./auction.lifecycle.service.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const requireAuctionId = (value) => {
    if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
        throw generateError("auctionId must be a valid UUID", 400);
    }
    return value;
};

const listAuctionsController = asyncWrapper(async (req, res) => {
    const result = await listAuctions({
        status: req.query.status,
        page: req.query.page,
        limit: req.query.limit,
    });

    res.status(200).json({ success: true, data: result });
});

const getAuctionController = asyncWrapper(async (req, res) => {
    const result = await getAuctionDetails({
        auctionId: requireAuctionId(req.params.auctionId),
        companyId: req.userData?.companyId ?? null,
    });

    res.status(200).json({ success: true, data: result });
});

const getAuctionBidsController = asyncWrapper(async (req, res) => {
    const bids = await getAuctionBids({ auctionId: requireAuctionId(req.params.auctionId) });
    res.status(200).json({ success: true, data: bids });
});

const joinAuctionController = asyncWrapper(async (req, res) => {
    const result = await joinAuction({
        auctionId: requireAuctionId(req.params.auctionId),
        userId: req.userData.userId,
        companyId: req.userData.companyId,
    });
    res.status(201).json({ success: true, data: result });
});

const placeBidController = asyncWrapper(async (req, res) => {
    const result = await placeBid({
        auctionId: requireAuctionId(req.params.auctionId),
        amount: req.body.amount,
        userId: req.userData.userId,
        companyId: req.userData.companyId,
    });
    res.status(201).json({ success: true, data: result });
});

const requestInspectionController = asyncWrapper(async (req, res) => {
    const { scheduledAt } = req.body;
    if (
        scheduledAt !== undefined &&
        (typeof scheduledAt !== "string" || Number.isNaN(Date.parse(scheduledAt)))
    ) {
        throw generateError("scheduledAt must be a valid ISO date", 400);
    }

    const result = await requestInspection({
        auctionId: requireAuctionId(req.params.auctionId),
        userId: req.userData.userId,
        companyId: req.userData.companyId,
        scheduledAt,
    });
    res.status(201).json({ success: true, data: result });
});

const payAuctionWinnerController = asyncWrapper(async (req, res) => {
    const order = await payAuctionWinner({
        auctionId: requireAuctionId(req.params.auctionId),
        userId: req.userData.userId,
        companyId: req.userData.companyId,
    });
    res.status(201).json({ success: true, data: order });
});

const validateAuctionStatus = (req, res, next) => {
    const allowed = new Set([
        "SCHEDULED",
        "ACTIVE",
        "AWAITING_WINNER_PAYMENT",
        "OFFERED_TO_SECOND_BIDDER",
        "SOLD",
        "NO_SALE",
        "CANCELLED",
    ]);

    if (req.query.status && !allowed.has(req.query.status)) {
        return next(generateError("Invalid auction status", 400));
    }
    next();
};

export {
    getAuctionBidsController,
    getAuctionController,
    joinAuctionController,
    listAuctionsController,
    payAuctionWinnerController,
    placeBidController,
    requestInspectionController,
    validateAuctionStatus,
};
