import asyncWrapper from "../../middlewares/async.wrapper.js";
import generateError from "../../utils/generate.error.js";
import {
    getAuctionBids,
    getAuctionDetails,
    decideAuctionWinnerOffer,
    joinAuction,
    listAuctions,
    listCompanyAuctions,
    payAuctionWinner,
    quoteAuctionPayment,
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

const listMyAuctionsController = asyncWrapper(async (req, res) => {
    const result = await listCompanyAuctions({
        companyId: req.userData.companyId,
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
        roles: req.userData?.roles ?? [],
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
        addressId: typeof req.body?.addressId === "string" ? req.body.addressId : null,
    });
    res.status(201).json({ success: true, data: order });
});

const quoteAuctionPaymentController = asyncWrapper(async (req, res) => {
    const quote = await quoteAuctionPayment({
        auctionId: requireAuctionId(req.params.auctionId),
        userId: req.userData.userId,
        companyId: req.userData.companyId,
        addressId: typeof req.query?.addressId === "string" ? req.query.addressId : null,
    });
    res.status(200).json({
        success: true,
        data: {
            productAmount: Number(quote.productAmount),
            shippingAmount: Number(quote.shippingAmount),
            bundles: quote.bundles,
            bundlePrice: Number(quote.bundlePrice),
            weightKg: Number(quote.weightKg),
            total: Number(quote.total),
            deliveryAddress: quote.deliveryAddress,
            platformShips: quote.platformShips === true,
        },
    });
});

const decideAuctionWinnerOfferController = asyncWrapper(async (req, res) => {
    const result = await decideAuctionWinnerOffer({
        auctionId: requireAuctionId(req.params.auctionId),
        decision: req.body?.decision,
        userId: req.userData.userId,
        companyId: req.userData.companyId,
    });
    res.status(200).json({ success: true, data: result });
});

const validateAuctionStatus = (req, res, next) => {
    const allowed = new Set([
        "SCHEDULED",
        "ACTIVE",
        "ENDED",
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
    decideAuctionWinnerOfferController,
    joinAuctionController,
    listAuctionsController,
    listMyAuctionsController,
    payAuctionWinnerController,
    quoteAuctionPaymentController,
    placeBidController,
    requestInspectionController,
    validateAuctionStatus,
};
