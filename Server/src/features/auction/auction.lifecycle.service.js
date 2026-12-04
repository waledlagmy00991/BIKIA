import { prisma } from "../../config/db.js";
import generateError from "../../utils/generate.error.js";
import { notifySiteAdmins } from "../admin/admin.audit.service.js";
import { getPlatformWallet, rejectPlatformCompany } from "./platform.company.service.js";
import {
    changeLockedBalance,
    creditAvailableWallet,
    debitAvailableWallet,
} from "./wallet.ledger.service.js";
import { normalizeMoney, sameMoney, toDecimal } from "./money.js";
import {
    notifyCompanyMembers,
    notifyCompanyOwners,
    notifyRoleUsers,
    notifyUser,
    writeNotifications,
} from "../notifications/user.notification.service.js";

const AUCTION_DURATION_MS = 48 * 60 * 60 * 1000;
const INITIAL_PARTICIPATION_WINDOW_MS = 5 * 24 * 60 * 60 * 1000;
const INITIAL_SCHEDULE_DELAY_MS = 5 * 24 * 60 * 60 * 1000;
const JOIN_EXTENSION_WINDOW_MS = 24 * 60 * 60 * 1000;
const JOIN_EXTENSION_MS = 24 * 60 * 60 * 1000;
const ANTI_SNIPE_WINDOW_MS = 5 * 60 * 1000;
const WINNER_PAYMENT_WINDOW_MS = 24 * 60 * 60 * 1000;
const ESCROW_PERIOD_MS = 14 * 24 * 60 * 60 * 1000;
const INSPECTION_FEE_SPX = 200;
const BID_ROLES = new Set(["BUYER", "ADMIN", "OWNER"]);

const lockAuction = async (tx, auctionId) => {
    await tx.$queryRaw`SELECT "id" FROM "Auction" WHERE "id" = ${auctionId}::uuid FOR UPDATE`;
};

const requireActiveMember = async (tx, { userId, companyId }) => {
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

    if (!user.roles.some(({ name }) => BID_ROLES.has(name))) {
        throw generateError("You are not allowed to participate in auctions", 403);
    }

    if (user.company.verificationStatus !== "VERIFIED") {
        throw generateError("Your company must be verified to participate in auctions", 403);
    }

    return user;
};

const getAuction = (tx, auctionId) => tx.auction.findUnique({
    where: { id: auctionId },
    include: {
        listing: true,
        deposits: true,
    },
});

const countPaidParticipantCompanies = (auction) => new Set(
    auction.deposits
        .filter((deposit) =>
            deposit.status === "PAID" &&
            deposit.companyId !== auction.listing.companyId
        )
        .map((deposit) => deposit.companyId)
).size;

const refundOrForfeitDeposit = async (tx, {
    deposit,
    platformWallet,
    actorUserId,
    forfeit,
    now,
}) => {
    if (deposit.status !== "PAID") {
        return false;
    }

    try {
    await changeLockedBalance(tx, {
        walletId: platformWallet.id,
        amount: deposit.amount,
        direction: "DECREASE",
        type: "DEPOSIT_RELEASE",
        idempotencyKey: `auction-deposit:${deposit.id}:release`,
        description: forfeit ? "Release forfeited auction deposit" : "Release refunded auction deposit",
        actorUserId,
        auctionDepositId: deposit.id,
    });

    if (forfeit) {
        await creditAvailableWallet(tx, {
            companyId: platformWallet.companyId,
            amount: deposit.amount,
            type: "DEPOSIT_FORFEITURE",
            idempotencyKey: `auction-deposit:${deposit.id}:forfeit-credit`,
            description: "Forfeited auction participation deposit",
            actorUserId,
            auctionDepositId: deposit.id,
        });

        await tx.auctionDeposit.update({
            where: { id: deposit.id },
            data: { status: "FORFEITED", forfeitedAt: now },
        });
        await notifyUser(tx, deposit.userId, {
            eventKey: `auction-deposit-forfeited:${deposit.id}`,
            type: "AUCTION_DEPOSIT_FORFEITED",
            message: "Your auction deposit was forfeited because the selected bidder did not complete payment.",
            resourceType: "Auction",
            resourceId: deposit.auctionId,
        });
    } else {
        await creditAvailableWallet(tx, {
            companyId: deposit.companyId,
            amount: deposit.amount,
            type: "DEPOSIT_REFUND",
            idempotencyKey: `auction-deposit:${deposit.id}:refund-credit`,
            description: "Refund auction participation deposit",
            actorUserId,
            auctionDepositId: deposit.id,
        });

        await tx.auctionDeposit.update({
            where: { id: deposit.id },
            data: { status: "REFUNDED", refundedAt: now },
        });
        await notifyUser(tx, deposit.userId, {
            eventKey: `auction-deposit-refunded:${deposit.id}`,
            type: "AUCTION_DEPOSIT_REFUNDED",
            message: "Your auction deposit was returned to your company wallet.",
            resourceType: "Auction",
            resourceId: deposit.auctionId,
        });
    }

    return true;
    } catch (error) {
        if (!forfeit && error && typeof error === "object") {
            error.auctionRefundFailure = true;
        }
        throw error;
    }
};

const settleAuctionDeposits = async (tx, {
    auction,
    winnerCompanyId,
    actorUserId,
    now,
}) => {
    const paidDeposits = auction.deposits.filter((deposit) => deposit.status === "PAID");
    if (paidDeposits.length === 0) {
        return;
    }

    const { wallet: platformWallet } = await getPlatformWallet(tx);
    for (const deposit of paidDeposits) {
        await refundOrForfeitDeposit(tx, {
            deposit,
            platformWallet,
            actorUserId,
            forfeit: deposit.companyId === winnerCompanyId,
            now,
        });
    }
};

const notifyAuctionParticipants = (tx, auction, notification, { excludeCompanyId } = {}) =>
    writeNotifications(
        tx,
        auction.deposits
            .filter((deposit) =>
                deposit.status === "PAID" &&
                deposit.companyId !== auction.listing.companyId &&
                deposit.companyId !== excludeCompanyId &&
                typeof deposit.userId === "string" &&
                deposit.userId.length > 0
            )
            .map((deposit) => deposit.userId),
        notification
    );

const closeAuctionWithoutSale = async (
    tx,
    auction,
    now,
    reason,
    resultType = "AUCTION_NO_SALE"
) => {
    await settleAuctionDeposits(tx, {
        auction,
        winnerCompanyId: null,
        now,
    });
    const closed = await tx.auction.update({
        where: { id: auction.id },
        data: {
            status: "NO_SALE",
            cancellationReason: reason,
            winnerPaymentDeadline: null,
            secondBidderPaymentDeadline: null,
            offeredToBidId: null,
        },
    });
    await notifyCompanyOwners(tx, auction.listing.companyId, {
        eventKey: `auction-closed:${auction.id}`,
        type: resultType,
        message: "Your auction closed without a qualifying sale.",
        resourceType: "Auction",
        resourceId: auction.id,
        payload: { reason },
    });
    await notifyAuctionParticipants(tx, auction, {
        eventKey: `auction-closed:${auction.id}`,
        type: resultType,
        message: "The auction closed without a qualifying sale.",
        resourceType: "Auction",
        resourceId: auction.id,
        payload: { reason },
    });
    return closed;
};

const joinAuction = async ({
    auctionId,
    userId,
    companyId,
    db = prisma,
    now = new Date(),
}) => db.$transaction(async (tx) => {
    await lockAuction(tx, auctionId);
    const user = await requireActiveMember(tx, { userId, companyId });
    const auction = await getAuction(tx, auctionId);

    if (!auction) {
        throw generateError("Auction not found", 404);
    }

    const usesPublicationBasedSchedule = auction.usesPublicationBasedSchedule === true;
    const isScheduledOpen =
        auction.status === "SCHEDULED" &&
        (usesPublicationBasedSchedule
            ? true
            : !auction.startsAt || auction.startsAt > now);
    const isActiveOpen =
        auction.status === "ACTIVE" &&
        !usesPublicationBasedSchedule &&
        (!auction.endsAt || auction.endsAt > now);

    if ((!isScheduledOpen && !isActiveOpen) || auction.listing.status !== "PUBLISHED") {
        throw generateError("This auction is not accepting participants", 409);
    }
    if (usesPublicationBasedSchedule &&
        (!auction.originalParticipationDeadline || !auction.participationDeadline)) {
        throw generateError("This auction's participation schedule is not initialized", 409);
    }
    if (usesPublicationBasedSchedule && auction.participationDeadline <= now) {
        throw generateError("This auction is not accepting participants", 409);
    }

    if (auction.listing.companyId === companyId) {
        throw generateError("You cannot participate in your own company's auction", 403);
    }

    const existingDeposit = auction.deposits.find((deposit) => deposit.companyId === companyId);
    if (existingDeposit) {
        throw generateError("This company has already joined the auction", 409);
    }

    const paidParticipantsBeforeJoin = countPaidParticipantCompanies(auction);
    const shouldExtendParticipation =
        usesPublicationBasedSchedule &&
        paidParticipantsBeforeJoin === 1 &&
        !auction.participationExtendedAt &&
        now.getTime() >=
            auction.originalParticipationDeadline.getTime() - JOIN_EXTENSION_WINDOW_MS &&
        now < auction.originalParticipationDeadline;

    const { wallet: platformWallet } = await getPlatformWallet(tx);
    const deposit = await tx.auctionDeposit.create({
        data: {
            auctionId,
            userId: user.id,
            companyId,
            amount: auction.depositAmount,
            status: "PENDING",
        },
    });

    await debitAvailableWallet(tx, {
        companyId,
        amount: auction.depositAmount,
        type: "DEPOSIT_PAYMENT",
        idempotencyKey: `auction-deposit:${deposit.id}:buyer-debit`,
        description: "Auction participation deposit",
        actorUserId: user.id,
        auctionDepositId: deposit.id,
    });

    await changeLockedBalance(tx, {
        walletId: platformWallet.id,
        amount: auction.depositAmount,
        direction: "INCREASE",
        type: "ESCROW_LOCK",
        idempotencyKey: `auction-deposit:${deposit.id}:platform-lock`,
        description: "Lock auction participation deposit",
        actorUserId: user.id,
        auctionDepositId: deposit.id,
    });

    const paidDeposit = await tx.auctionDeposit.update({
        where: { id: deposit.id },
        data: {
            status: "PAID",
            paidAt: now,
            paymentReference: `wallet:${deposit.id}`,
        },
    });
    await notifyUser(tx, user.id, {
        eventKey: `auction-joined:${paidDeposit.id}`,
        type: "AUCTION_JOINED",
        message: "Your company joined the auction and its participation deposit was locked.",
        resourceType: "Auction",
        resourceId: auctionId,
    });
    await notifyCompanyMembers(tx, auction.listing.companyId, {
        eventKey: `auction-participant-joined:${paidDeposit.id}`,
        type: "AUCTION_PARTICIPANT_JOINED",
        message: "A buyer company joined your auction.",
        resourceType: "Auction",
        resourceId: auctionId,
    });

    let updatedAuction = shouldExtendParticipation
        ? await tx.auction.update({
            where: { id: auctionId },
            data: {
                participationDeadline: new Date(
                    auction.originalParticipationDeadline.getTime() + JOIN_EXTENSION_MS
                ),
                participationExtendedAt: now,
            },
        })
        : auction;

    if (
        !usesPublicationBasedSchedule &&
        auction.status === "SCHEDULED" &&
        paidParticipantsBeforeJoin + 1 >= 2
    ) {
        let startsAt = auction.startsAt;
        if (!startsAt) {
            startsAt = new Date(now.getTime() + INITIAL_SCHEDULE_DELAY_MS);
        } else if (startsAt.getTime() - now.getTime() <= JOIN_EXTENSION_WINDOW_MS) {
            startsAt = new Date(now.getTime() + JOIN_EXTENSION_MS);
        }

        if (!auction.startsAt || startsAt.getTime() !== auction.startsAt.getTime()) {
            const endsAt = new Date(startsAt.getTime() + AUCTION_DURATION_MS);
            updatedAuction = await tx.auction.update({
                where: { id: auctionId },
                data: {
                    startsAt,
                    endsAt,
                    originalEndsAt: endsAt,
                },
            });
        }
    }

    if (paidParticipantsBeforeJoin === 1) {
        await notifyCompanyOwners(tx, auction.listing.companyId, {
            eventKey: `auction-minimum-participants:${auctionId}`,
            type: "AUCTION_MIN_PARTICIPANTS_REACHED",
            message: "Your auction has reached the minimum number of participating companies.",
            resourceType: "Auction",
            resourceId: auctionId,
        });
    }
    if (shouldExtendParticipation) {
        await notifyCompanyOwners(tx, auction.listing.companyId, {
            eventKey: `auction-participation-extended:${auctionId}`,
            type: "AUCTION_EXTENDED",
            message: "The auction participation period was extended by 24 hours.",
            resourceType: "Auction",
            resourceId: auctionId,
            payload: { participationDeadline: updatedAuction.participationDeadline.toISOString() },
        });
    }

    return {
        deposit: paidDeposit,
        auction: updatedAuction,
    };
});

const placeBid = async ({
    auctionId,
    amount: inputAmount,
    userId,
    companyId,
    db = prisma,
    now = new Date(),
}) => db.$transaction(async (tx) => {
    await lockAuction(tx, auctionId);
    const user = await requireActiveMember(tx, { userId, companyId });
    const auction = await getAuction(tx, auctionId);

    if (!auction) {
        throw generateError("Auction not found", 404);
    }

    if (
        auction.status !== "ACTIVE" ||
        !auction.startsAt ||
        auction.startsAt > now ||
        !auction.endsAt ||
        auction.endsAt <= now ||
        auction.listing.status !== "PUBLISHED"
    ) {
        throw generateError("This auction is not accepting bids", 409);
    }

    if (auction.listing.companyId === companyId) {
        throw generateError("You cannot bid on your own company's auction", 403);
    }

    const deposit = auction.deposits.find(
        (entry) => entry.companyId === companyId && entry.status === "PAID"
    );
    if (!deposit) {
        throw generateError("Your company must join the auction before bidding", 403);
    }

    const amount = normalizeMoney(inputAmount, "Bid amount");
    if (amount.greaterThan("9999999999.99")) {
        throw generateError("Bid amount exceeds the maximum allowed value", 400);
    }

    const highestBid = await tx.bid.findFirst({
        where: { auctionId },
        orderBy: [{ amount: "desc" }, { createdAt: "asc" }],
    });
    const startingPrice = toDecimal(auction.startingPrice);
    const minimumBidIncrement = toDecimal(auction.minimumBidIncrement);
    const highestAmount = toDecimal(highestBid?.amount ?? startingPrice);
    const minimumBid = highestAmount.greaterThan(startingPrice)
        ? highestAmount.plus(minimumBidIncrement)
        : startingPrice.plus(minimumBidIncrement);

    if (amount.lessThan(minimumBid)) {
        throw generateError(`Bid must be at least ${minimumBid.toFixed(2)} SPX`, 400);
    }

    const offsetFromMinimum = amount.minus(minimumBid);
    if (minimumBidIncrement.greaterThan(0) && !offsetFromMinimum.mod(minimumBidIncrement).isZero()) {
        throw generateError(
            `Bid must increase in steps of ${minimumBidIncrement.toFixed(2)} SPX`,
            400
        );
    }

    const bid = await tx.bid.create({
        data: { auctionId, userId: user.id, companyId, amount },
    });
    const remainingTime = auction.endsAt.getTime() - now.getTime();
    const endsAt = remainingTime <= ANTI_SNIPE_WINDOW_MS
        ? new Date(now.getTime() + ANTI_SNIPE_WINDOW_MS)
        : auction.endsAt;

    if (endsAt !== auction.endsAt) {
        await tx.auction.update({
            where: { id: auctionId },
            data: { endsAt },
        });
    }

    if (highestBid && highestBid.companyId !== companyId) {
        await notifyUser(tx, highestBid.userId, {
            eventKey: `auction-outbid:${bid.id}`,
            type: "AUCTION_OUTBID",
            message: "Another participant placed a higher bid in an auction you joined.",
            resourceType: "Auction",
            resourceId: auctionId,
            payload: { highestBid: amount.toFixed(2) },
        });
    }
    await notifyUser(tx, user.id, {
        eventKey: `auction-bid-leading:${bid.id}`,
        type: "AUCTION_BID_LEADING",
        message: "Your bid is currently the highest bid in this auction.",
        resourceType: "Auction",
        resourceId: auctionId,
        payload: { amount: amount.toFixed(2) },
    });
    await notifyCompanyMembers(tx, auction.listing.companyId, {
        eventKey: `auction-bid-placed:${bid.id}`,
        type: "AUCTION_NEW_BID",
        message: "A new bid was placed on your auction listing.",
        resourceType: "Auction",
        resourceId: auctionId,
        payload: { bidId: bid.id, amount: amount.toFixed(2) },
    });

    return { bid, minimumNextBid: amount.plus(minimumBidIncrement).toFixed(2), endsAt };
});

const listAuctions = async ({ status, page = 1, limit = 20, db = prisma }) => {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const where = {
        listing: { status: "PUBLISHED" },
        ...(status && { status }),
    };

    const [items, total] = await Promise.all([
        db.auction.findMany({
            where,
            include: {
                listing: {
                    select: {
                        id: true,
                        title: true,
                        description: true,
                        price: true,
                        totalQuantity: true,
                        unit: true,
                        condition: true,
                        city: true,
                        governorate: true,
                        companyId: true,
                        createdById: true,
                        category: { select: { id: true, name: true } },
                        company: { select: { id: true, name: true } },
                        media: { orderBy: { displayOrder: "asc" } },
                    },
                },
                bids: {
                    take: 1,
                    orderBy: [{ amount: "desc" }, { createdAt: "asc" }],
                    select: { amount: true, createdAt: true },
                },
                deposits: {
                    where: { status: "PAID" },
                    select: { id: true },
                },
                _count: { select: { bids: true, deposits: true } },
            },
            orderBy: [{ startsAt: "asc" }, { createdAt: "desc" }],
            skip: (safePage - 1) * safeLimit,
            take: safeLimit,
        }),
        db.auction.count({ where }),
    ]);

    const normalizedItems = items.map((item) => {
        const { bids: topBids, deposits: paidDeposits, ...rest } = item;
        return {
            ...rest,
            highestBid: topBids?.[0] ?? null,
            participantCount: paidDeposits ? paidDeposits.length : (item._count?.deposits ?? 0),
        };
    });

    return { items: normalizedItems, page: safePage, limit: safeLimit, total };
};

const getAuctionDetails = async ({ auctionId, companyId, db = prisma }) => {
    const auction = await db.auction.findFirst({
        where: { id: auctionId, listing: { status: "PUBLISHED" } },
        include: {
            listing: {
                select: {
                    id: true,
                    title: true,
                    description: true,
                    type: true,
                    price: true,
                    totalQuantity: true,
                    unit: true,
                    condition: true,
                    city: true,
                    governorate: true,
                    companyId: true,
                    createdById: true,
                    category: { select: { id: true, name: true } },
                    company: { select: { id: true, name: true } },
                    media: { orderBy: { displayOrder: "asc" } },
                },
            },
            _count: { select: { bids: true, deposits: true } },
        },
    });

    if (!auction) {
        throw generateError("Auction not found", 404);
    }

    const [highestBid, ownDeposit, participantCount, winnerBid, offeredToBid] = await Promise.all([
        db.bid.findFirst({
            where: { auctionId },
            orderBy: [{ amount: "desc" }, { createdAt: "asc" }],
            select: { amount: true, createdAt: true },
        }),
        companyId
            ? db.auctionDeposit.findUnique({
                where: { auctionId_companyId: { auctionId, companyId } },
                select: { status: true, amount: true, paidAt: true },
            })
            : null,
        db.auctionDeposit.count({
            where: { auctionId, status: "PAID" },
        }),
        auction.winnerBidId
            ? db.bid.findUnique({
                where: { id: auction.winnerBidId },
                select: { id: true, companyId: true, amount: true, createdAt: true },
            })
            : null,
        auction.offeredToBidId
            ? db.bid.findUnique({
                where: { id: auction.offeredToBidId },
                select: { id: true, companyId: true, amount: true, createdAt: true },
            })
            : null,
    ]);

    return { ...auction, highestBid, ownDeposit, participantCount, winnerBid, offeredToBid };
};

const getAuctionBids = async ({ auctionId, db = prisma }) => {
    const exists = await db.auction.findFirst({
        where: { id: auctionId, listing: { status: "PUBLISHED" } },
        select: { id: true },
    });
    if (!exists) {
        throw generateError("Auction not found", 404);
    }

    return db.bid.findMany({
        where: { auctionId },
        select: { amount: true, createdAt: true },
        orderBy: [{ amount: "desc" }, { createdAt: "asc" }],
        take: 100,
    });
};

const requestInspection = async ({
    auctionId,
    userId,
    companyId,
    scheduledAt,
    db = prisma,
    now = new Date(),
}) => db.$transaction(async (tx) => {
    await lockAuction(tx, auctionId);
    const user = await requireActiveMember(tx, { userId, companyId });
    const auction = await tx.auction.findUnique({
        where: { id: auctionId },
        include: { listing: true },
    });

    if (
        !auction ||
        !["SCHEDULED", "ACTIVE"].includes(auction.status) ||
        (auction.endsAt && auction.endsAt <= now) ||
        auction.listing.status !== "PUBLISHED"
    ) {
        throw generateError("This auction is not accepting inspection requests", 409);
    }

    if (auction.listing.companyId === companyId) {
        throw generateError("You cannot request an inspection for your own listing", 403);
    }

    const participation = await tx.auctionDeposit.findUnique({
        where: { auctionId_companyId: { auctionId, companyId } },
    });
    if (!participation || participation.status !== "PAID") {
        throw generateError("Join the auction before requesting an inspection", 403);
    }

    const { company: platformCompany } = await getPlatformWallet(tx);
    const inspectionTime = scheduledAt ? new Date(scheduledAt) : null;
    if (inspectionTime && (!Number.isFinite(inspectionTime.getTime()) || inspectionTime <= now)) {
        throw generateError("Inspection time must be in the future", 400);
    }

    const inspection = await tx.inspectionRequest.create({
        data: {
            auctionId,
            requestedById: user.id,
            companyId,
            serviceFee: INSPECTION_FEE_SPX,
            paymentStatus: "PENDING",
            ...(inspectionTime && { scheduledAt: inspectionTime }),
        },
    });

    await debitAvailableWallet(tx, {
        companyId,
        amount: INSPECTION_FEE_SPX,
        type: "INSPECTION_FEE_DEBIT",
        idempotencyKey: `inspection:${inspection.id}:requester-debit`,
        description: "Auction inspection service fee",
        actorUserId: user.id,
        inspectionRequestId: inspection.id,
    });

    await creditAvailableWallet(tx, {
        companyId: platformCompany.id,
        amount: INSPECTION_FEE_SPX,
        type: "INSPECTION_FEE_CREDIT",
        idempotencyKey: `inspection:${inspection.id}:platform-credit`,
        description: "Auction inspection service fee",
        actorUserId: user.id,
        inspectionRequestId: inspection.id,
    });

    const paidInspection = await tx.inspectionRequest.update({
        where: { id: inspection.id },
        data: {
            paymentStatus: "PAID",
            paidAt: now,
            paymentReference: `wallet:${inspection.id}`,
        },
    });
    await notifyUser(tx, user.id, {
        eventKey: `inspection-request-paid:${inspection.id}`,
        type: "INSPECTION_REQUEST_PAID",
        message: "Your auction inspection request was submitted and paid.",
        resourceType: "Auction",
        resourceId: auctionId,
    });
    await notifyCompanyMembers(tx, auction.listing.companyId, {
        eventKey: `inspection-request-paid:${inspection.id}`,
        type: "INSPECTION_REQUESTED",
        message: "A buyer requested an inspection for your auction listing.",
        resourceType: "Auction",
        resourceId: auctionId,
    });
    await notifySiteAdmins(tx, {
        eventKey: `inspection-request-created:${inspection.id}`,
        type: "INSPECTION_REQUEST_CREATED",
        message: "A paid auction inspection request is ready for assignment.",
        resourceType: "InspectionRequest",
        resourceId: inspection.id,
    });
    return paidInspection;
});

const payAuctionWinner = async ({
    auctionId,
    userId,
    companyId,
    db = prisma,
    now = new Date(),
}) => db.$transaction(async (tx) => {
    await lockAuction(tx, auctionId);
    const user = await requireActiveMember(tx, { userId, companyId });
    const auction = await getAuction(tx, auctionId);

    if (!auction) {
        throw generateError("Auction not found", 404);
    }

    const isPrimaryWinner = auction.status === "AWAITING_WINNER_PAYMENT";
    const isSecondBidder = auction.status === "OFFERED_TO_SECOND_BIDDER";
    if (!isPrimaryWinner && !isSecondBidder) {
        throw generateError("This auction is not awaiting payment", 409);
    }

    const bidId = isPrimaryWinner ? auction.winnerBidId : auction.offeredToBidId;
    const deadline = isPrimaryWinner
        ? auction.winnerPaymentDeadline
        : auction.secondBidderPaymentDeadline;

    if (!bidId || !deadline || deadline <= now) {
        throw generateError("The winner payment deadline has expired", 409);
    }

    const bid = await tx.bid.findUnique({ where: { id: bidId } });
    if (!bid || bid.companyId !== companyId) {
        throw generateError("Only the selected winning bidder can pay for this auction", 403);
    }

    const { wallet: platformWallet } = await getPlatformWallet(tx);
    const order = await tx.order.create({
        data: {
            auctionId,
            listingId: auction.listingId,
            winningBidId: bid.id,
            buyerCompanyId: companyId,
            sellerCompanyId: auction.listing.companyId,
            buyerUserId: user.id,
            amount: bid.amount,
            escrowAmount: bid.amount,
            quantity: auction.listing.totalQuantity,
            status: "ESCROW",
            paidAt: now,
            escrowReleaseAt: new Date(now.getTime() + ESCROW_PERIOD_MS),
        },
    });

    await debitAvailableWallet(tx, {
        companyId,
        amount: order.amount,
        type: "AUCTION_PAYMENT",
        idempotencyKey: `auction-order:${order.id}:buyer-debit`,
        description: "Winning auction payment",
        actorUserId: user.id,
        orderId: order.id,
    });

    await changeLockedBalance(tx, {
        walletId: platformWallet.id,
        amount: order.amount,
        direction: "INCREASE",
        type: "ESCROW_LOCK",
        idempotencyKey: `auction-order:${order.id}:platform-lock`,
        description: "Lock winning auction payment in escrow",
        actorUserId: user.id,
        orderId: order.id,
    });

    const deposits = await tx.auctionDeposit.findMany({
        where: { auctionId, status: "PAID" },
    });
    for (const deposit of deposits) {
        await refundOrForfeitDeposit(tx, {
            deposit,
            platformWallet,
            actorUserId: user.id,
            forfeit: deposit.companyId === companyId,
            now,
        });
    }

    await tx.auction.update({
        where: { id: auctionId },
        data: {
            status: "SOLD",
            winnerBidId: bid.id,
            offeredToBidId: null,
            winnerPaymentDeadline: null,
            secondBidderPaymentDeadline: null,
        },
    });
    await notifyUser(tx, user.id, {
        eventKey: `auction-won:${auctionId}`,
        type: "AUCTION_WON",
        message: "You won the auction and completed payment.",
        resourceType: "Auction",
        resourceId: auctionId,
        payload: { orderId: order.id, amount: order.amount.toString() },
    });
    await notifyCompanyOwners(tx, auction.listing.companyId, {
        eventKey: `auction-sold:${auctionId}`,
        type: "AUCTION_WON",
        message: "Your auction was sold and the winning payment is held in escrow.",
        resourceType: "Auction",
        resourceId: auctionId,
        payload: { orderId: order.id, amount: order.amount.toString() },
    });
    await notifyAuctionParticipants(tx, auction, {
        eventKey: `auction-sold:${auctionId}`,
        type: "AUCTION_LOST",
        message: "The auction was sold to another participating company.",
        resourceType: "Auction",
        resourceId: auctionId,
        payload: { orderId: order.id },
    }, { excludeCompanyId: companyId });

    await tx.listing.update({
        where: { id: auction.listingId },
        data: { status: "SOLD", availableQuantity: 0 },
    });
    await notifyCompanyOwners(tx, auction.listing.companyId, {
        eventKey: `auction-listing-sold:${auctionId}`,
        type: "LISTING_SOLD_OUT",
        message: "Your auction listing has been sold.",
        resourceType: "Listing",
        resourceId: auction.listingId,
    });

    await notifyUser(tx, user.id, {
        eventKey: `auction-payment-confirmed:${order.id}`,
        type: "ORDER_PAYMENT_CONFIRMED",
        message: "Your winning auction payment was confirmed and the funds are held in escrow.",
        resourceType: "Order",
        resourceId: order.id,
        payload: { amount: order.amount.toString() },
    });
    await notifyCompanyMembers(tx, order.sellerCompanyId, {
        eventKey: `auction-payment-confirmed:${order.id}`,
        type: "ORDER_PAYMENT_CONFIRMED",
        message: "A buyer paid for your auction listing. The funds are held in escrow.",
        resourceType: "Order",
        resourceId: order.id,
    });

    return order;
});

const cancelAuctionInTransaction = async (tx, {
    auctionId,
    reason,
    actorUserId,
    now = new Date(),
}) => {
    await lockAuction(tx, auctionId);
    const auction = await getAuction(tx, auctionId);
    if (!auction) {
        throw generateError("Auction not found", 404);
    }

    if (auction.status === "CANCELLED") {
        return { auction, duplicate: true };
    }
    if (["SOLD", "NO_SALE"].includes(auction.status)) {
        throw generateError("A completed auction cannot be cancelled", 409);
    }

    await settleAuctionDeposits(tx, { auction, winnerCompanyId: null, actorUserId, now });
    const cancelled = await tx.auction.update({
        where: { id: auctionId },
        data: {
            status: "CANCELLED",
            cancellationReason: reason,
            winnerPaymentDeadline: null,
            secondBidderPaymentDeadline: null,
            offeredToBidId: null,
        },
    });

    await notifyCompanyOwners(tx, auction.listing.companyId, {
        eventKey: `auction-cancelled:${auctionId}`,
        type: "AUCTION_CANCELLED",
        message: "Your auction was cancelled.",
        resourceType: "Auction",
        resourceId: auctionId,
        payload: { reason },
    });
    await notifyAuctionParticipants(tx, auction, {
        eventKey: `auction-cancelled:${auctionId}`,
        type: "AUCTION_CANCELLED",
        message: "The auction was cancelled.",
        resourceType: "Auction",
        resourceId: auctionId,
        payload: { reason },
    });

    return { auction: cancelled, duplicate: false };
};

const startAuction = async (db, auctionId, now) => db.$transaction(async (tx) => {
    await lockAuction(tx, auctionId);
    const auction = await getAuction(tx, auctionId);
    if (!auction || auction.status !== "SCHEDULED") {
        return false;
    }
    const usesPublicationBasedSchedule = auction.usesPublicationBasedSchedule === true;
    if (usesPublicationBasedSchedule) {
        if (!auction.participationDeadline || auction.participationDeadline > now) {
            return false;
        }
    } else if (!auction.startsAt || auction.startsAt > now) {
        return false;
    }

    if (auction.listing.status !== "PUBLISHED") {
        await cancelAuctionInTransaction(tx, {
            auctionId,
            reason: "LISTING_NOT_PUBLISHED",
            now,
        });
        return true;
    }

    if (usesPublicationBasedSchedule && countPaidParticipantCompanies(auction) < 2) {
        await cancelAuctionInTransaction(tx, {
            auctionId,
            reason: "INSUFFICIENT_PARTICIPANTS",
            now,
        });
        return true;
    }

    const startsAt = usesPublicationBasedSchedule ? now : auction.startsAt;
    const endsAt = usesPublicationBasedSchedule
        ? new Date(startsAt.getTime() + AUCTION_DURATION_MS)
        : auction.endsAt || new Date(startsAt.getTime() + AUCTION_DURATION_MS);
    await tx.auction.update({
        where: { id: auctionId },
        data: {
            status: "ACTIVE",
            startsAt,
            endsAt,
            originalEndsAt: auction.originalEndsAt || endsAt,
        },
    });
    await notifyCompanyOwners(tx, auction.listing.companyId, {
        eventKey: `auction-started:${auction.id}`,
        type: "AUCTION_STARTED",
        message: "Bidding is now open for your auction.",
        resourceType: "Auction",
        resourceId: auction.id,
        payload: { startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() },
    });
    await notifyAuctionParticipants(tx, auction, {
        eventKey: `auction-started:${auction.id}`,
        type: "AUCTION_STARTED",
        message: "Bidding is now open for an auction you joined.",
        resourceType: "Auction",
        resourceId: auction.id,
        payload: { startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() },
    });
    return true;
});

const endAuction = async (db, auctionId, now) => db.$transaction(async (tx) => {
    await lockAuction(tx, auctionId);
    const auction = await getAuction(tx, auctionId);
    if (!auction || auction.status !== "ACTIVE" || !auction.endsAt || auction.endsAt > now) {
        return false;
    }

    const highestBid = await tx.bid.findFirst({
        where: { auctionId },
        orderBy: [{ amount: "desc" }, { createdAt: "asc" }],
    });
    if (
        !highestBid ||
        (auction.reservePrice && highestBid.amount.lessThan(auction.reservePrice))
    ) {
        await closeAuctionWithoutSale(
            tx,
            auction,
            now,
            "NO_QUALIFYING_BID",
            highestBid ? "AUCTION_RESERVE_NOT_MET" : "AUCTION_NO_SALE"
        );
        return true;
    }

    const paymentDeadline = new Date(now.getTime() + WINNER_PAYMENT_WINDOW_MS);
    await tx.auction.update({
        where: { id: auctionId },
        data: {
            status: "AWAITING_WINNER_PAYMENT",
            winnerBidId: highestBid.id,
            winnerPaymentDeadline: paymentDeadline,
        },
    });
    await notifyCompanyOwners(tx, auction.listing.companyId, {
        eventKey: `auction-ended:${auctionId}`,
        type: "AUCTION_ENDED",
        message: "Auction bidding has ended and the selected bidder has 24 hours to pay.",
        resourceType: "Auction",
        resourceId: auctionId,
    });
    await notifyAuctionParticipants(tx, auction, {
        eventKey: `auction-ended:${auctionId}`,
        type: "AUCTION_ENDED",
        message: "Auction bidding has ended.",
        resourceType: "Auction",
        resourceId: auctionId,
    });
    await notifyUser(tx, highestBid.userId, {
        eventKey: `auction-winner-payment:${auctionId}:${highestBid.id}`,
        type: "AUCTION_WINNER_PAYMENT_REQUIRED",
        message: "You won the auction. Pay within 24 hours to complete the purchase.",
        resourceType: "Auction",
        resourceId: auctionId,
        payload: { paymentDeadline: paymentDeadline.toISOString() },
    });
    return true;
});

const handlePaymentDeadline = async (db, auctionId, now) => db.$transaction(async (tx) => {
    await lockAuction(tx, auctionId);
    const auction = await getAuction(tx, auctionId);
    if (!auction) {
        return false;
    }

    const primaryExpired =
        auction.status === "AWAITING_WINNER_PAYMENT" &&
        auction.winnerPaymentDeadline &&
        auction.winnerPaymentDeadline <= now;
    const secondExpired =
        auction.status === "OFFERED_TO_SECOND_BIDDER" &&
        auction.secondBidderPaymentDeadline &&
        auction.secondBidderPaymentDeadline <= now;

    if (!primaryExpired && !secondExpired) {
        return false;
    }

    const defaultedBidId = primaryExpired ? auction.winnerBidId : auction.offeredToBidId;
    const defaultedBid = defaultedBidId
        ? await tx.bid.findUnique({ where: { id: defaultedBidId } })
        : null;
    const { wallet: platformWallet } = await getPlatformWallet(tx);
    const forfeitedDeposit = defaultedBid
        ? auction.deposits.find(
            (deposit) => deposit.companyId === defaultedBid.companyId && deposit.status === "PAID"
        )
        : null;

    if (forfeitedDeposit) {
        await refundOrForfeitDeposit(tx, {
            deposit: forfeitedDeposit,
            platformWallet,
            forfeit: true,
            now,
        });
    }

    if (primaryExpired && defaultedBid) {
        const bids = await tx.bid.findMany({
            where: { auctionId },
            orderBy: [{ amount: "desc" }, { createdAt: "asc" }],
        });
        const secondBid = bids.find((bid) =>
            bid.companyId !== defaultedBid.companyId &&
            (!auction.reservePrice || bid.amount.greaterThanOrEqualTo(auction.reservePrice))
        );

        if (secondBid) {
            const paymentDeadline = new Date(now.getTime() + WINNER_PAYMENT_WINDOW_MS);
            await tx.auction.update({
                where: { id: auctionId },
                data: {
                    status: "OFFERED_TO_SECOND_BIDDER",
                    offeredToBidId: secondBid.id,
                    secondBidderPaymentDeadline: paymentDeadline,
                },
            });
            await notifyUser(tx, secondBid.userId, {
                eventKey: `auction-second-bidder-payment:${auctionId}:${secondBid.id}`,
                type: "AUCTION_WINNER_PAYMENT_REQUIRED",
                message: "The highest bidder did not pay. You have been offered the auction and have 24 hours to pay.",
                resourceType: "Auction",
                resourceId: auctionId,
                payload: { paymentDeadline: paymentDeadline.toISOString() },
            });
            return true;
        }
    }

    const remaining = await tx.auctionDeposit.findMany({
        where: { auctionId, status: "PAID" },
    });
    for (const deposit of remaining) {
        await refundOrForfeitDeposit(tx, {
            deposit,
            platformWallet,
            forfeit: false,
            now,
        });
    }

    await tx.auction.update({
        where: { id: auctionId },
        data: {
            status: "NO_SALE",
            cancellationReason: "WINNER_PAYMENT_DEADLINE_EXPIRED",
            winnerPaymentDeadline: null,
            secondBidderPaymentDeadline: null,
            offeredToBidId: null,
        },
    });
    await notifyCompanyOwners(tx, auction.listing.companyId, {
        eventKey: `auction-no-sale:${auctionId}`,
        type: "AUCTION_NO_SALE",
        message: "Your auction closed without a completed sale.",
        resourceType: "Auction",
        resourceId: auctionId,
    });
    await notifyAuctionParticipants(tx, auction, {
        eventKey: `auction-no-sale:${auctionId}`,
        type: "AUCTION_NO_SALE",
        message: "The auction closed without a completed sale.",
        resourceType: "Auction",
        resourceId: auctionId,
    });
    return true;
});

const processAuctionDeadlines = async ({
    db = prisma,
    now = new Date(),
    batchSize = 100,
    logger = console,
} = {}) => {
    const due = await db.auction.findMany({
        where: {
            OR: [
                {
                    status: "SCHEDULED",
                    usesPublicationBasedSchedule: true,
                    participationDeadline: { lte: now },
                },
                {
                    status: "SCHEDULED",
                    OR: [
                        { usesPublicationBasedSchedule: false },
                        { usesPublicationBasedSchedule: null },
                    ],
                    startsAt: { lte: now },
                },
                {
                    status: "ACTIVE",
                    endsAt: { lte: now },
                },
                {
                    status: "AWAITING_WINNER_PAYMENT",
                    winnerPaymentDeadline: { lte: now },
                },
                {
                    status: "OFFERED_TO_SECOND_BIDDER",
                    secondBidderPaymentDeadline: { lte: now },
                },
            ],
        },
        select: { id: true, status: true },
        orderBy: { updatedAt: "asc" },
        take: batchSize,
    });

    let processed = 0;
    for (const auction of due) {
        try {
            if (auction.status === "SCHEDULED") {
                processed += Number(await startAuction(db, auction.id, now));
            } else if (auction.status === "ACTIVE") {
                processed += Number(await endAuction(db, auction.id, now));
            } else {
                processed += Number(await handlePaymentDeadline(db, auction.id, now));
            }
        } catch (error) {
            logger.error(`Auction lifecycle processing failed for ${auction.id}`, error);
            try {
                const notificationType = error?.auctionRefundFailure
                    ? "WALLET_REFUND_FAILED"
                    : "ADMIN_SYSTEM_ALERT";
                await db.$transaction((tx) => notifyRoleUsers(tx, ["SITE_ADMIN"], {
                    eventKey: `auction-lifecycle-failed:${auction.id}:${error?.code || error?.status || "error"}`,
                    type: notificationType,
                    message: error?.auctionRefundFailure
                        ? "An auction deposit refund failed and requires review."
                        : "An auction lifecycle operation failed and requires review.",
                    resourceType: "Auction",
                    resourceId: auction.id,
                    payload: { errorCode: error?.code || null, status: error?.status || null },
                }));
            } catch (notificationError) {
                logger.error(
                    `Auction lifecycle failure notification could not be saved for ${auction.id}`,
                    notificationError
                );
            }
        }
    }

    await notifyAuctionsEndingSoon({ db, now, logger, batchSize });
    return processed;
};

const notifyAuctionsEndingSoon = async ({ db, now, logger, batchSize }) => {
    const deadline = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const auctions = await db.auction.findMany({
        where: {
            status: "ACTIVE",
            endsAt: { gt: now, lte: deadline },
        },
        select: {
            id: true,
            listing: { select: { companyId: true } },
            deposits: {
                where: { status: "PAID" },
                select: { userId: true, companyId: true },
            },
        },
        orderBy: { endsAt: "asc" },
        take: batchSize,
    });

    for (const auction of auctions) {
        const notification = {
            eventKey: `auction-ending-soon:${auction.id}`,
            type: "AUCTION_ENDING_SOON",
            message: "Auction bidding is scheduled to end within 24 hours.",
            resourceType: "Auction",
            resourceId: auction.id,
        };
        try {
            await db.$transaction(async (tx) => {
                await notifyCompanyOwners(tx, auction.listing.companyId, notification);
                await writeNotifications(
                    tx,
                    auction.deposits
                        .filter((deposit) => deposit.companyId !== auction.listing.companyId)
                        .map((deposit) => deposit.userId),
                    notification
                );
            });
        } catch (error) {
            logger.error(`Auction ending-soon notification failed for ${auction.id}`, error);
        }
    }
};

const releaseMatureEscrows = async ({ db = prisma, now = new Date(), batchSize = 100 } = {}) => {
    const orders = await db.order.findMany({
        where: {
            status: "ESCROW",
            escrowReleaseAt: { lte: now },
        },
        select: { id: true },
        orderBy: { escrowReleaseAt: "asc" },
        take: batchSize,
    });

    let released = 0;
    for (const { id } of orders) {
        const didRelease = await db.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${id}::uuid FOR UPDATE`;
            const order = await tx.order.findUnique({
                where: { id },
                include: { auction: true },
            });
            if (
                !order ||
                order.status !== "ESCROW" ||
                !order.escrowReleaseAt ||
                order.escrowReleaseAt > now
            ) {
                return false;
            }
            if (!sameMoney(order.amount, order.escrowAmount)) {
                throw generateError("Order total and locked escrow amount do not match", 409);
            }

            const { wallet: platformWallet } = await getPlatformWallet(tx);
            await changeLockedBalance(tx, {
                walletId: platformWallet.id,
                amount: order.amount,
                direction: "DECREASE",
                type: "ESCROW_RELEASE",
                idempotencyKey: `order:${order.id}:escrow-release`,
                description: "Release auction escrow to seller",
                orderId: order.id,
            });

            await creditAvailableWallet(tx, {
                companyId: order.sellerCompanyId,
                amount: order.amount,
                type: "ESCROW_RELEASE",
                idempotencyKey: `order:${order.id}:seller-credit`,
                description: "Auction proceeds released from escrow",
                orderId: order.id,
                createIfMissing: true,
            });

            await tx.order.update({
                where: { id: order.id },
                data: {
                    status: "COMPLETED",
                    escrowAmount: 0,
                    completedAt: now,
                },
            });

            await notifySiteAdmins(tx, {
                eventKey: `order-escrow-released:${order.id}`,
                type: "ESCROW_RELEASED",
                message: "An order escrow was released to the seller.",
                resourceType: "Order",
                resourceId: order.id,
            });
            await notifyUser(tx, order.buyerUserId, {
                eventKey: `order-escrow-released:${order.id}`,
                type: "ORDER_COMPLETED",
                message: "The escrow period ended and your order was completed.",
                resourceType: "Order",
                resourceId: order.id,
            });
            await notifyCompanyMembers(tx, order.sellerCompanyId, {
                eventKey: `order-escrow-released:${order.id}`,
                type: "ORDER_COMPLETED",
                message: "Escrow funds were released for your order.",
                resourceType: "Order",
                resourceId: order.id,
            });
            return true;
        });
        released += Number(didRelease);
    }

    return released;
};

const expireApprovedPurchaseRequests = async ({
    db = prisma,
    now = new Date(),
    batchSize = 100,
} = {}) => {
    const candidates = await db.purchaseRequest.findMany({
        where: { status: "APPROVED", paymentDeadline: { lte: now } },
        select: {
            id: true,
            listingId: true,
            order: { select: { id: true } },
        },
        orderBy: { paymentDeadline: "asc" },
        take: batchSize,
    });

    let expired = 0;
    for (const candidate of candidates) {
        const didExpire = await db.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT "id" FROM "Listing" WHERE "id" = ${candidate.listingId}::uuid FOR UPDATE`;
            const current = await tx.purchaseRequest.findUnique({
                where: { id: candidate.id },
                select: { order: { select: { id: true } } },
            });
            const orderId = current?.order?.id ?? candidate.order?.id;
            if (orderId) {
                await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${orderId}::uuid FOR UPDATE`;
            }
            await tx.$queryRaw`SELECT "id" FROM "PurchaseRequest" WHERE "id" = ${candidate.id}::uuid FOR UPDATE`;

            const request = await tx.purchaseRequest.findUnique({
                where: { id: candidate.id },
                include: { listing: true, order: true },
            });
            if (
                !request ||
                request.status !== "APPROVED" ||
                !request.paymentDeadline ||
                request.paymentDeadline > now
            ) {
                return false;
            }

            if (request.inventoryReserved) {
                const released = await tx.listing.updateMany({
                    where: {
                        id: request.listingId,
                        reservedQuantity: { gte: request.requestedQuantity },
                    },
                    data: {
                        availableQuantity: { increment: request.requestedQuantity },
                        reservedQuantity: { decrement: request.requestedQuantity },
                    },
                });
                if (released.count !== 1) {
                    throw generateError("Reserved inventory is inconsistent", 409);
                }
            }

            if (request.order?.status === "AWAITING_PAYMENT") {
                await tx.order.update({
                    where: { id: request.order.id },
                    data: { status: "CANCELLED" },
                });
            }
            await tx.purchaseRequest.update({
                where: { id: request.id },
                data: { status: "EXPIRED", inventoryReserved: false },
            });

            await notifyUser(tx, request.buyerUserId, {
                eventKey: `purchase-request-expired:${request.id}`,
                type: "PURCHASE_REQUEST_EXPIRED",
                message: "The approved purchase request expired because payment was not received within 72 hours.",
                resourceType: "PurchaseRequest",
                resourceId: request.id,
            });
            await notifyCompanyMembers(tx, request.listing.companyId, {
                eventKey: `purchase-request-expired:${request.id}`,
                type: "PURCHASE_REQUEST_EXPIRED",
                message: "An approved purchase request expired without payment.",
                resourceType: "PurchaseRequest",
                resourceId: request.id,
            });
            return true;
        });
        expired += Number(didExpire);
    }

    return expired;
};

const runAuctionLifecycle = async ({ db = prisma, now = new Date(), logger = console } = {}) => {
    const auctionsProcessed = await processAuctionDeadlines({ db, now, logger });
    const escrowsReleased = await releaseMatureEscrows({ db, now });
    const purchaseRequestsExpired = await expireApprovedPurchaseRequests({ db, now });
    return { auctionsProcessed, escrowsReleased, purchaseRequestsExpired };
};

export {
    ANTI_SNIPE_WINDOW_MS,
    AUCTION_DURATION_MS,
    ESCROW_PERIOD_MS,
    INITIAL_SCHEDULE_DELAY_MS,
    INITIAL_PARTICIPATION_WINDOW_MS,
    INSPECTION_FEE_SPX,
    JOIN_EXTENSION_MS,
    JOIN_EXTENSION_WINDOW_MS,
    WINNER_PAYMENT_WINDOW_MS,
    cancelAuctionInTransaction,
    expireApprovedPurchaseRequests,
    getAuctionBids,
    getAuctionDetails,
    joinAuction,
    listAuctions,
    payAuctionWinner,
    placeBid,
    processAuctionDeadlines,
    releaseMatureEscrows,
    requestInspection,
    runAuctionLifecycle,
};
