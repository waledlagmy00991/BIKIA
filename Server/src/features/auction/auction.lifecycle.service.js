import { prisma } from "../../config/db.js";
import { Prisma } from "../../generated/prisma/client.ts";
import generateError from "../../utils/generate.error.js";
import { notifySiteAdmins } from "../admin/admin.audit.service.js";
import { getPlatformWallet, rejectPlatformCompany } from "./platform.company.service.js";
import { settleEscrowToSeller } from "./escrow.settlement.service.js";
import { NOTIFICATION_TYPES } from "../notifications/notification.constants.js";
import {
    changeLockedBalance,
    creditAvailableWallet,
    debitAvailableWallet,
} from "./wallet.ledger.service.js";
import { normalizeMoney, sameMoney, toDecimal } from "./money.js";
import { computeShippingAmount, quoteOrderShipping, resolveDeliveryAddress } from "../shipping/shipping.service.js";
import { notifyCompanyMembers, notifyUser } from "../notifications/user.notification.service.js";
import { AUCTION_DAY_MS, isValidAuctionDurationDays } from "./auction.duration.js";
import { purgeConversationForOrder } from "../chat/chat.service.js";
import { newTrackingToken } from "../shipping/shipping.fee.service.js";

const INITIAL_SCHEDULE_DELAY_MS = 5 * 24 * 60 * 60 * 1000;
const JOIN_EXTENSION_WINDOW_MS = 24 * 60 * 60 * 1000;
const JOIN_EXTENSION_MS = 24 * 60 * 60 * 1000;
const ANTI_SNIPE_WINDOW_MS = 10 * 60 * 1000;
const ANTI_SNIPE_EXTENSION_MS = 30 * 60 * 1000;
const WINNER_PAYMENT_WINDOW_MS = 72 * 60 * 60 * 1000;
const SECOND_BIDDER_PAYMENT_WINDOW_MS = 24 * 60 * 60 * 1000;
const ESCROW_PERIOD_MS = 14 * 24 * 60 * 60 * 1000;
const INSPECTION_FEE_BAME = 200;
const BID_ROLES = new Set(["BUYER", "ADMIN", "OWNER"]);
const PUBLIC_AUCTION_PRIVATE_FIELDS = [
    "reservePrice",
    "sellerDecision",
    "winnerBidId",
    "offeredToBidId",
    "winnerPaymentDeadline",
    "secondBidderPaymentDeadline",
    "cancellationReason",
];

const omitFields = (value, fields) => {
    const visible = { ...value };
    for (const field of fields) {
        delete visible[field];
    }
    return visible;
};

const getParticipationExtendedStart = (auction, participantCount, now) => {
    if (
        auction.status !== "SCHEDULED" ||
        participantCount !== 2 ||
        !auction.startsAt ||
        auction.startsAt.getTime() <= now.getTime() ||
        auction.startsAt.getTime() - now.getTime() > JOIN_EXTENSION_WINDOW_MS
    ) {
        return null;
    }

    return new Date(auction.startsAt.getTime() + JOIN_EXTENSION_MS);
};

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

const upsertPendingAuctionOrder = async (tx, { auction, bid }) => {
    const data = {
        listingId: auction.listingId,
        winningBidId: bid.id,
        buyerCompanyId: bid.companyId,
        sellerCompanyId: auction.listing.companyId,
        buyerUserId: bid.userId,
        amount: bid.amount,
        escrowAmount: 0,
        quantity: auction.listing.totalQuantity,
        status: "AWAITING_PAYMENT",
        paidAt: null,
        escrowReleaseAt: null,
        shippingStatus: auction.listing.shippingResponsibility === "BUYER" ? "NOT_STARTED" : "PROCESSING",
    };
    if (!tx.order.upsert) {
        if (tx.order.findUnique) {
            const pendingOrder = await tx.order.findUnique({ where: { auctionId: auction.id } });
            if (pendingOrder) return tx.order.update({ where: { id: pendingOrder.id }, data });
        }
        return tx.order.create({ data: { auctionId: auction.id, ...data } });
    }
    return tx.order.upsert({
        where: { auctionId: auction.id },
        create: { auctionId: auction.id, ...data },
        update: data,
    });
};

const cancelPendingAuctionOrder = (tx, auctionId) => {
    if (!tx.order.updateMany) return Promise.resolve();
    return tx.order.updateMany({
        where: { auctionId, status: "AWAITING_PAYMENT" },
        data: { status: "CANCELLED" },
    });
};

const refundOrForfeitDeposit = async (tx, {
    deposit,
    platformWallet,
    sellerCompanyId,
    actorUserId,
    forfeit,
    now,
}) => {
    if (!["PAID", "RETAINED"].includes(deposit.status)) {
        return false;
    }

    if (forfeit) {
        const total = toDecimal(deposit.amount).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
        // Half-up gives seller the extra cent for an odd-cent deposit; the platform receives the remainder.
        const sellerShare = total.div(2).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
        const platformShare = total.minus(sellerShare).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

        let forfeitedCount = 1;
        if (tx.auctionDeposit.updateMany) {
            const forfeited = await tx.auctionDeposit.updateMany({
                where: { id: deposit.id, status: { in: ["PAID", "RETAINED"] } },
                data: { status: "FORFEITED", forfeitedAt: now },
            });
            forfeitedCount = forfeited.count;
        } else {
            Object.assign(deposit, { status: "FORFEITED", forfeitedAt: now });
        }
        if (forfeitedCount !== 1) return false;

        await changeLockedBalance(tx, {
            walletId: platformWallet.id,
            amount: deposit.amount,
            direction: "DECREASE",
            type: "DEPOSIT_RELEASE",
            idempotencyKey: `auction-deposit:${deposit.id}:release`,
            description: "Release forfeited auction deposit",
            actorUserId,
            auctionDepositId: deposit.id,
        });

        await creditAvailableWallet(tx, {
            companyId: sellerCompanyId,
            amount: sellerShare,
            type: "DEPOSIT_FORFEITURE",
            idempotencyKey: `auction-deposit:${deposit.id}:seller-compensation`,
            description: "Seller compensation for winning bidder payment default (50% of forfeited deposit)",
            actorUserId,
            auctionDepositId: deposit.id,
            createIfMissing: true,
        });
        if (platformShare.greaterThan(0)) {
            await creditAvailableWallet(tx, {
                companyId: platformWallet.companyId,
                amount: platformShare,
                type: "DEPOSIT_FORFEITURE",
                idempotencyKey: `auction-deposit:${deposit.id}:platform-revenue`,
                description: "Platform revenue from winning bidder payment default (50% remainder of forfeited deposit)",
                actorUserId,
                auctionDepositId: deposit.id,
            });
        }
        await notifyCompanyMembers(tx, sellerCompanyId, {
            eventKey: `auction-seller-compensation:${deposit.id}`,
            type: "AUCTION_DEPOSIT_FORFEITED",
            message: `The winning bidder defaulted. Your 50% auction deposit compensation was credited: ${sellerShare.toString()}.`,
            resourceType: "Auction",
            resourceId: deposit.auctionId,
            payload: { sellerShare: sellerShare.toString(), platformShare: platformShare.toString() },
        });
        await notifySiteAdmins(tx, {
            eventKey: `auction-platform-revenue:${deposit.id}`,
            type: "AUCTION_DEPOSIT_FORFEITED",
            message: `The platform 50% share of a forfeited auction deposit was credited: ${platformShare.toString()}.`,
            resourceType: "Auction",
            resourceId: deposit.auctionId,
            payload: { sellerShare: sellerShare.toString(), platformShare: platformShare.toString() },
        });
        await notifyUser(tx, deposit.userId, {
            eventKey: `auction-deposit-forfeited:${deposit.id}`,
            type: "AUCTION_DEPOSIT_FORFEITED",
            message: "Your auction deposit was forfeited because payment was not completed within 72 hours.",
            resourceType: "Auction",
            resourceId: deposit.auctionId,
            payload: {
                totalAmount: total.toString(),
                sellerShare: sellerShare.toString(),
                platformShare: platformShare.toString(),
                roundingRule: "HALF_UP_SELLER_SHARE_PLATFORM_REMAINDER",
            },
        });
    } else {
        let refundedCount = 1;
        if (tx.auctionDeposit.updateMany) {
            const refunded = await tx.auctionDeposit.updateMany({
                where: { id: deposit.id, status: "PAID" },
                data: { status: "REFUNDED", refundedAt: now },
            });
            refundedCount = refunded.count;
        } else {
            Object.assign(deposit, { status: "REFUNDED", refundedAt: now });
        }
        if (refundedCount !== 1) return false;

        await changeLockedBalance(tx, {
            walletId: platformWallet.id,
            amount: deposit.amount,
            direction: "DECREASE",
            type: "DEPOSIT_RELEASE",
            idempotencyKey: `auction-deposit:${deposit.id}:release`,
            description: "Release refunded auction deposit",
            actorUserId,
            auctionDepositId: deposit.id,
        });

        await creditAvailableWallet(tx, {
            companyId: deposit.companyId,
            amount: deposit.amount,
            type: "DEPOSIT_REFUND",
            idempotencyKey: `auction-deposit:${deposit.id}:refund-credit`,
            description: "Refund auction participation deposit",
            actorUserId,
            auctionDepositId: deposit.id,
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
};

const settleAuctionDeposits = async (tx, {
    auction,
    winnerCompanyId,
    actorUserId,
    now,
}) => {
    const paidDeposits = auction.deposits.filter((deposit) => deposit.status === "PAID");
    if (paidDeposits.length === 0) return;

    for (const deposit of paidDeposits) {
        if (deposit.companyId === winnerCompanyId) {
            if (tx.auctionDeposit.updateMany) {
                await tx.auctionDeposit.updateMany({
                    where: { id: deposit.id, status: "PAID" },
                    data: { status: "RETAINED" },
                });
            } else {
                Object.assign(deposit, { status: "RETAINED" });
            }
            continue;
        }
        await refundOrForfeitDeposit(tx, {
            deposit,
            platformWallet: (await getPlatformWallet(tx)).wallet,
            sellerCompanyId: auction.listing.companyId,
            actorUserId,
            forfeit: false,
            now,
        });
    }
};

const closeAuctionWithoutSale = async (tx, auction, now, reason) => {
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
    await notifyCompanyMembers(tx, auction.listing.companyId, {
        eventKey: `auction-closed:${auction.id}`,
        type: "AUCTION_CLOSED",
        message: "Your auction closed without a qualifying sale.",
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
// Use a fresh snapshot after waiting for the auction row lock.
}) => db.$transaction(async (tx) => {
    await lockAuction(tx, auctionId);
    const user = await requireActiveMember(tx, { userId, companyId });
    const auction = await getAuction(tx, auctionId);

    if (!auction) {
        throw generateError("Auction not found", 404);
    }

    const isScheduledOpen =
        auction.status === "SCHEDULED" &&
        (!auction.startsAt || auction.startsAt > now);
    const isActiveOpen =
        auction.status === "ACTIVE" &&
        (!auction.endsAt || auction.endsAt > now);

    if ((!isScheduledOpen && !isActiveOpen) || auction.listing.status !== "PUBLISHED") {
        throw generateError("This auction is not accepting participants", 409);
    }

    if (auction.listing.companyId === companyId) {
        throw generateError("You cannot participate in your own company's auction", 403);
    }

    const existingDeposit = auction.deposits.find((deposit) => deposit.companyId === companyId);
    if (existingDeposit) {
        throw generateError("This company has already joined the auction", 409);
    }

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

    const participants = await tx.auctionDeposit.count({
        where: { auctionId, status: "PAID" },
    });

    let updatedAuction = auction;
    const extendedStart = getParticipationExtendedStart(auction, participants, now);
    if (extendedStart) {
        updatedAuction = await tx.auction.update({
            where: { id: auctionId },
            data: { startsAt: extendedStart },
        });
    }

    return {
        deposit: paidDeposit,
        auction: updatedAuction,
    };
});

// Use a fresh snapshot after waiting for the auction row lock.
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

    // Accepted bids must strictly increase, so the highest bid is also the latest accepted bid.
    const highestBid = await tx.bid.findFirst({
        where: { auctionId },
        orderBy: [{ amount: "desc" }, { createdAt: "asc" }],
    });
    if (highestBid?.companyId === companyId) {
        throw generateError("Another company must place a bid before you can bid again.", 409);
    }

    const amount = normalizeMoney(inputAmount, "Bid amount");
    if (amount.greaterThan("9999999999.99")) {
        throw generateError("Bid amount exceeds the maximum allowed value", 400);
    }

    const startingPrice = toDecimal(auction.startingPrice);
    const minimumBidIncrement = toDecimal(auction.minimumBidIncrement);
    const highestAmount = toDecimal(highestBid?.amount ?? startingPrice);
    const minimumBid = highestAmount.greaterThan(startingPrice)
        ? highestAmount.plus(minimumBidIncrement)
        : startingPrice.plus(minimumBidIncrement);

    if (amount.lessThan(minimumBid)) {
        throw generateError(`Bid must be at least ${minimumBid.toFixed(2)} BAME`, 400);
    }

    const offsetFromMinimum = amount.minus(minimumBid);
    if (minimumBidIncrement.greaterThan(0) && !offsetFromMinimum.mod(minimumBidIncrement).isZero()) {
        throw generateError(
            `Bid must increase in steps of ${minimumBidIncrement.toFixed(2)} BAME`,
            400
        );
    }

    const bid = await tx.bid.create({
        data: { auctionId, userId: user.id, companyId, amount },
    });
    const remainingTime = auction.endsAt.getTime() - now.getTime();
    const endsAt = remainingTime <= ANTI_SNIPE_WINDOW_MS
        ? new Date(auction.endsAt.getTime() + ANTI_SNIPE_EXTENSION_MS)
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
    await notifyCompanyMembers(tx, auction.listing.companyId, {
        eventKey: `auction-bid-placed:${bid.id}`,
        type: "AUCTION_BID_PLACED",
        message: "A new bid was placed on your auction listing.",
        resourceType: "Auction",
        resourceId: auctionId,
        payload: { bidId: bid.id, amount: amount.toFixed(2) },
    });

    return { bid, minimumNextBid: amount.plus(minimumBidIncrement).toFixed(2), endsAt };
}, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });

const queryAuctions = async ({ where, page, limit, db, publicListing = false }) => {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));

    const items = await db.auction.findMany({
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
                        ...(!publicListing && { companyId: true, createdById: true }),
                        status: true,
                        category: { select: { id: true, name: true } },
                        company: {
                            select: {
                                ...(!publicListing && { id: true }),
                                name: true,
                            },
                        },
                        media: {
                            orderBy: { displayOrder: "asc" },
                            select: {
                                id: true,
                                url: true,
                                type: true,
                                displayOrder: true,
                                publicId: true,
                                resourceType: true,
                            },
                        },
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
        });
    const total = await db.auction.count({ where });

    const normalizedItems = items.map((item) => {
        const { bids: topBids, deposits: paidDeposits, ...rest } = item;
        const visible = publicListing
            ? omitFields(rest, PUBLIC_AUCTION_PRIVATE_FIELDS)
            : rest;
        if (publicListing && visible.listing) {
            visible.listing = omitFields(visible.listing, ["companyId", "createdById"]);
            visible.listing.company = visible.listing.company
                ? { name: visible.listing.company.name }
                : null;
        }
        return {
            ...visible,
            highestBid: topBids?.[0] ?? null,
            participantCount: paidDeposits ? paidDeposits.length : (item._count?.deposits ?? 0),
        };
    });

    return { items: normalizedItems, page: safePage, limit: safeLimit, total };
};

const listAuctions = async ({ status, page = 1, limit = 20, db = prisma }) =>
    queryAuctions({
        where: {
            listing: { status: "PUBLISHED" },
            ...(status && { status }),
        },
        page,
        limit,
        db,
        publicListing: true,
    });

const listCompanyAuctions = async ({
    companyId,
    status,
    page = 1,
    limit = 20,
    db = prisma,
}) => {
    if (!companyId) {
        throw generateError("An authenticated company is required", 403);
    }

    return queryAuctions({
        where: {
            listing: { companyId },
            ...(status && { status }),
        },
        page,
        limit,
        db,
    });
};

const getAuctionDetails = async ({ auctionId, companyId, roles = [], db = prisma }) => {
    const auction = await db.auction.findFirst({
        where: { id: auctionId },
        include: {
            listing: {
                select: {
                    id: true,
                    status: true,
                    title: true,
                    description: true,
                    type: true,
                    price: true,
                    totalQuantity: true,
                    unit: true,
                    condition: true,
                    city: true,
                    governorate: true,
                    fullAddress: true,
                    shippingResponsibility: true,
                    storageRequirements: true,
                    defects: true,
                    specifications: true,
                    minimumOrderQuantity: true,
                    availableQuantity: true,
                    companyId: true,
                    createdById: true,
                    category: { select: { id: true, name: true } },
                    company: { select: { id: true, name: true } },
                    media: {
                        orderBy: { displayOrder: "asc" },
                        select: {
                            id: true,
                            url: true,
                            type: true,
                            displayOrder: true,
                            publicId: true,
                            resourceType: true,
                        },
                    },
                },
            },
            _count: { select: { bids: true, deposits: true } },
        },
    });

    if (!auction) {
        throw generateError("Auction not found", 404);
    }
    if (auction.listing.status !== "PUBLISHED" && auction.listing.companyId !== companyId) {
        throw generateError("Auction not found", 404);
    }

    const [highestBid, ownDeposit, participantCount, winnerBid, offeredToBid, rejectedBid] = await Promise.all([
        db.bid.findFirst({
            where: { auctionId },
            orderBy: [{ amount: "desc" }, { createdAt: "asc" }],
            select: { amount: true, companyId: true, createdAt: true },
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
                select: {
                    id: true,
                    userId: true,
                    companyId: true,
                    amount: true,
                    createdAt: true,
                    user: { select: { name: true } },
                    company: { select: { name: true } },
                },
            })
            : null,
        auction.offeredToBidId
            ? db.bid.findUnique({
                where: { id: auction.offeredToBidId },
                select: {
                    id: true,
                    userId: true,
                    companyId: true,
                    amount: true,
                    createdAt: true,
                    user: { select: { name: true } },
                    company: { select: { name: true } },
                },
            })
            : null,
        auction.sellerDecision?.rejectedBidId
            ? db.bid.findUnique({
                where: { id: auction.sellerDecision.rejectedBidId },
                select: {
                    id: true,
                    userId: true,
                    companyId: true,
                    amount: true,
                    createdAt: true,
                    user: { select: { name: true } },
                    company: { select: { name: true } },
                },
            })
            : null,
    ]);

    const viewerIsSeller = Boolean(companyId && auction.listing.companyId === companyId);
    const viewerCanDecideSeller = viewerIsSeller &&
        roles.some((role) => ["OWNER", "ADMIN"].includes(role));
    const viewerCanSeeWinner = Boolean(
        companyId &&
        (
            viewerIsSeller ||
            winnerBid?.companyId === companyId ||
            offeredToBid?.companyId === companyId ||
            rejectedBid?.companyId === companyId
        )
    );
    const viewerMustWaitForOtherCompany = Boolean(
        companyId && highestBid?.companyId === companyId
    );
    const publicHighestBid = highestBid
        ? { amount: highestBid.amount, createdAt: highestBid.createdAt }
        : null;
    const safeBid = (bid) => bid && ({
        id: bid.id,
        userId: bid.userId,
        companyId: bid.companyId,
        amount: bid.amount,
        createdAt: bid.createdAt,
        user: bid.user ? { name: bid.user.name } : null,
        company: bid.company ? { name: bid.company.name } : null,
    });
    const safeAuction = omitFields(auction, PUBLIC_AUCTION_PRIVATE_FIELDS);
    const safeListing = omitFields(auction.listing, ["companyId", "createdById", "company"]);
    const sellerDecision = auction.sellerDecision;
    const winnerPaymentDeadline = auction.winnerPaymentDeadline;
    const secondBidderPaymentDeadline = auction.secondBidderPaymentDeadline;

    return {
        ...safeAuction,
        listing: {
            ...safeListing,
            ...(viewerIsSeller && {
                companyId: auction.listing.companyId,
                createdById: auction.listing.createdById,
            }),
            company: auction.listing.company ? { name: auction.listing.company.name } : null,
        },
        highestBid: publicHighestBid,
        viewerMustWaitForOtherCompany,
        ownDeposit,
        participantCount,
        viewerIsSeller,
        viewerCanDecideSeller,
        sellerReviewPending: auction.status === "ENDED" && sellerDecision?.status === "PENDING",
        sellerDecision: viewerCanSeeWinner ? sellerDecision : null,
        winnerPaymentDeadline: viewerCanSeeWinner ? winnerPaymentDeadline : null,
        secondBidderPaymentDeadline: viewerCanSeeWinner ? secondBidderPaymentDeadline : null,
        winnerBid: viewerCanSeeWinner ? safeBid(winnerBid) : null,
        offeredToBid: viewerCanSeeWinner ? safeBid(offeredToBid) : null,
        rejectedBid: viewerCanSeeWinner ? safeBid(rejectedBid) : null,
    };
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
            serviceFee: INSPECTION_FEE_BAME,
            paymentStatus: "PENDING",
            ...(inspectionTime && { scheduledAt: inspectionTime }),
        },
    });

    await debitAvailableWallet(tx, {
        companyId,
        amount: INSPECTION_FEE_BAME,
        type: "INSPECTION_FEE_DEBIT",
        idempotencyKey: `inspection:${inspection.id}:requester-debit`,
        description: "Auction inspection service fee",
        actorUserId: user.id,
        inspectionRequestId: inspection.id,
    });

    await creditAvailableWallet(tx, {
        companyId: platformCompany.id,
        amount: INSPECTION_FEE_BAME,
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
        type: "INSPECTION_REQUEST_CREATED",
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
    addressId = null,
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

    const existingOrder = tx.order.findUnique
        ? await tx.order.findUnique({ where: { auctionId } })
        : null;
    if (existingOrder && existingOrder.status !== "AWAITING_PAYMENT") {
        return existingOrder;
    }

    const { wallet: platformWallet } = await getPlatformWallet(tx);
    const winningDeposit = await tx.auctionDeposit.findFirst({
        where: { auctionId, companyId, status: { in: ["PAID", "RETAINED"] } },
    });
    const platformShips = auction.listing.shippingResponsibility === "PLATFORM";
    const delivery = platformShips
        ? await resolveDeliveryAddress(tx, { userId, addressId })
        : null;
    const shipping = platformShips
        ? computeShippingAmount({
            quantity: auction.listing.totalQuantity,
            unit: auction.listing.unit,
            destination: delivery.destination,
        })
        : null;
    const orderTotal = toDecimal(bid.amount.toString()).plus(shipping?.amount ?? 0);
    const appliedDepositAmount = winningDeposit
        ? (winningDeposit.amount.lessThan(bid.amount) ? winningDeposit.amount : bid.amount)
        : toDecimal(0);
    const remainingPayment = orderTotal.minus(appliedDepositAmount);
    const orderData = {
        auctionId,
        listingId: auction.listingId,
        winningBidId: bid.id,
        buyerCompanyId: companyId,
        sellerCompanyId: auction.listing.companyId,
        buyerUserId: user.id,
        amount: orderTotal,
        escrowAmount: orderTotal,
        shippingAmount: shipping?.amount ?? toDecimal(0),
        shippingBundles: shipping?.bundles ?? null,
        shippingBundlePrice: shipping?.bundlePrice ?? null,
        shippingFee: shipping?.amount ?? toDecimal(0),
        ...(delivery && {
            deliveryAddressId: delivery.address.id,
            deliveryAddress: delivery.snapshot,
        }),
        quantity: auction.listing.totalQuantity,
        status: "ESCROW",
        paidAt: now,
        escrowReleaseAt: new Date(now.getTime() + ESCROW_PERIOD_MS),
        shippingStatus: auction.listing.shippingResponsibility === "BUYER" ? "NOT_STARTED" : "PROCESSING",
    };
    const order = existingOrder
        ? await tx.order.update({ where: { id: existingOrder.id }, data: orderData })
        : await tx.order.create({
            data: {
                auctionId,
                listingId: auction.listingId,
                trackingToken: newTrackingToken(),
                ...orderData,
            },
        });

    if (remainingPayment.greaterThan(0)) {
        await debitAvailableWallet(tx, {
            companyId,
            amount: remainingPayment,
            type: "AUCTION_PAYMENT",
            idempotencyKey: `auction-order:${order.id}:buyer-debit`,
            description: "Winning auction payment",
            actorUserId: user.id,
            orderId: order.id,
        });
    }

    if (winningDeposit && appliedDepositAmount.greaterThan(0)) {
        await changeLockedBalance(tx, {
            walletId: platformWallet.id,
            amount: appliedDepositAmount,
            direction: "DECREASE",
            type: "DEPOSIT_RELEASE",
            idempotencyKey: `auction-deposit:${winningDeposit.id}:apply`,
            description: "Apply retained auction deposit to winning payment",
            actorUserId: user.id,
            auctionId,
            auctionDepositId: winningDeposit.id,
            orderId: order.id,
        });
        const excessDeposit = toDecimal(winningDeposit.amount.toString()).minus(appliedDepositAmount);
        if (excessDeposit.greaterThan(0)) {
            await creditAvailableWallet(tx, {
                companyId,
                amount: excessDeposit,
                type: "DEPOSIT_REFUND",
                idempotencyKey: `auction-deposit:${winningDeposit.id}:excess-refund`,
                description: "Refund auction deposit amount above winning bid",
                actorUserId: user.id,
                auctionId,
                auctionDepositId: winningDeposit.id,
                orderId: order.id,
            });
        }
        await tx.auctionDeposit.updateMany({
            where: { id: winningDeposit.id, status: { in: ["PAID", "RETAINED"] } },
            data: { status: "APPLIED" },
        });
    }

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
        where: { auctionId, status: { in: ["PAID", "RETAINED"] } },
    });
    for (const deposit of deposits) {
        if (deposit.id === winningDeposit?.id) {
            continue;
        }
        await refundOrForfeitDeposit(tx, {
            deposit,
            platformWallet,
            actorUserId: user.id,
            sellerCompanyId: auction.listing.companyId,
            forfeit: false,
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

    await tx.listing.update({
        where: { id: auction.listingId },
        data: { status: "SOLD", availableQuantity: 0 },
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

const quoteAuctionPayment = async ({
    auctionId,
    userId,
    companyId,
    addressId = null,
    db = prisma,
    now = new Date(),
}) => {
    await requireActiveMember(db, { userId, companyId });
    const [auction, order] = await Promise.all([
        getAuction(db, auctionId),
        db.order.findUnique({
            where: { auctionId },
            include: { listing: { select: { unit: true, totalQuantity: true, shippingResponsibility: true } } },
        }),
    ]);

    if (!auction) {
        throw generateError("Auction not found", 404);
    }
    if (!order || order.buyerCompanyId !== companyId || order.status !== "AWAITING_PAYMENT") {
        throw generateError("This auction is not awaiting winner payment", 409);
    }

    const productAmount = order.amount.minus(order.shippingAmount);
    if (auction.listing.shippingResponsibility !== "PLATFORM") {
        return {
            productAmount,
            shippingAmount: toDecimal(0),
            bundles: 0,
            bundlePrice: toDecimal(0),
            weightKg: toDecimal(0),
            total: order.amount,
            deliveryAddress: null,
            platformShips: false,
        };
    }

    const quote = await quoteOrderShipping(db, {
        userId,
        addressId,
        quantity: auction.listing.totalQuantity,
        unit: auction.listing.unit,
        productAmount,
    });
    return {
        productAmount: quote.productAmount,
        shippingAmount: quote.shipping.amount,
        bundles: quote.shipping.bundles,
        bundlePrice: quote.shipping.bundlePrice,
        weightKg: quote.shipping.weightKg,
        total: quote.total,
        deliveryAddress: quote.delivery.snapshot,
        platformShips: true,
    };
};

const decideAuctionWinnerOffer = async ({
    auctionId,
    decision,
    userId,
    companyId,
    db = prisma,
    now = new Date(),
}) => db.$transaction(async (tx) => {
    await lockAuction(tx, auctionId);
    const user = await requireActiveMember(tx, { userId, companyId });
    if (!user.roles.some(({ name }) => ["OWNER", "ADMIN"].includes(name))) {
        throw generateError("Only a company owner or admin can decide the winning offer", 403);
    }

    if (!["approve", "reject"].includes(decision)) {
        throw generateError("Choose approve or reject for the winning offer", 400);
    }

    const auction = await getAuction(tx, auctionId);
    if (!auction) {
        throw generateError("Auction not found", 404);
    }
    if (auction.listing.companyId !== companyId) {
        throw generateError("Only the listing company can decide the winning offer", 403);
    }
    if (
        auction.status !== "ENDED" ||
        auction.sellerDecision?.status !== "PENDING" ||
        !auction.winnerBidId
    ) {
        throw generateError("The winning offer is no longer awaiting a seller decision", 409);
    }

    const winnerBid = await tx.bid.findUnique({ where: { id: auction.winnerBidId } });
    if (!winnerBid) {
        throw generateError("The winning bid was not found", 409);
    }
    if (auction.reservePrice && winnerBid.amount.lessThan(auction.reservePrice)) {
        throw generateError("The winning bid does not meet the reserve price", 409);
    }

    if (decision === "approve") {
        const paymentDeadline = new Date(now.getTime() + WINNER_PAYMENT_WINDOW_MS);
        const approved = await tx.auction.update({
            where: { id: auctionId },
            data: {
                status: "AWAITING_WINNER_PAYMENT",
                winnerPaymentDeadline: paymentDeadline,
                sellerDecision: {
                    ...auction.sellerDecision,
                    status: "APPROVED",
                    decidedAt: now.toISOString(),
                },
            },
        });
        await notifyUser(tx, winnerBid.userId, {
            eventKey: `auction-winner-payment:${auctionId}:${winnerBid.id}`,
            type: "AUCTION_WINNER_PAYMENT_REQUIRED",
            message: "The seller approved your winning offer. Pay within 72 hours.",
            resourceType: "Auction",
            resourceId: auctionId,
            payload: { paymentDeadline: paymentDeadline.toISOString() },
        });
        return approved;
    }

    const bids = await tx.bid.findMany({
        where: { auctionId },
        orderBy: [{ amount: "desc" }, { createdAt: "asc" }],
    });
    const secondBid = bids.find((bid) =>
        bid.companyId !== winnerBid.companyId &&
        (!auction.reservePrice || bid.amount.greaterThanOrEqualTo(auction.reservePrice))
    );
    const rejectedDecision = {
        ...auction.sellerDecision,
        status: "REJECTED",
        decidedAt: now.toISOString(),
        rejectedBidId: winnerBid.id,
        ...(secondBid && { offeredToBidId: secondBid.id }),
    };

    await notifyUser(tx, winnerBid.userId, {
        eventKey: `auction-seller-rejected:${auctionId}:${winnerBid.id}`,
        type: NOTIFICATION_TYPES.AUCTION_WINNER_OFFER_REJECTED,
        message: "The seller declined your winning offer.",
        resourceType: "Auction",
        resourceId: auctionId,
    });

    if (secondBid) {
        const paymentDeadline = new Date(now.getTime() + SECOND_BIDDER_PAYMENT_WINDOW_MS);
        const offered = await tx.auction.update({
            where: { id: auctionId },
            data: {
                status: "OFFERED_TO_SECOND_BIDDER",
                offeredToBidId: secondBid.id,
                secondBidderPaymentDeadline: paymentDeadline,
                winnerPaymentDeadline: null,
                sellerDecision: rejectedDecision,
            },
        });
        await notifyUser(tx, secondBid.userId, {
            eventKey: `auction-second-bidder-payment:${auctionId}:${secondBid.id}`,
            type: "AUCTION_WINNER_PAYMENT_REQUIRED",
            message: "The seller declined the highest offer. You have been offered the auction and have 72 hours to pay.",
            resourceType: "Auction",
            resourceId: auctionId,
            payload: { paymentDeadline: paymentDeadline.toISOString() },
        });
        return offered;
    }

    await tx.auction.update({
        where: { id: auctionId },
        data: { sellerDecision: rejectedDecision },
    });
    await closeAuctionWithoutSale(
        tx,
        { ...auction, sellerDecision: rejectedDecision },
        now,
        "SELLER_REJECTED_NO_SECOND_BID"
    );
    return getAuction(tx, auctionId);
}, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });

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
    await cancelPendingAuctionOrder(tx, auctionId);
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

    return { auction: cancelled, duplicate: false };
};

const startAuction = async (db, auctionId, now) => db.$transaction(async (tx) => {
    await lockAuction(tx, auctionId);
    const auction = await getAuction(tx, auctionId);
    if (!auction || auction.status !== "SCHEDULED" || !auction.startsAt || auction.startsAt > now) {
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

    const participatingCompanies = new Set(
        auction.deposits
            .filter((deposit) => deposit.status === "PAID")
            .map((deposit) => deposit.companyId)
    );
    if (participatingCompanies.size < 2) {
        await settleAuctionDeposits(tx, {
            auction,
            winnerCompanyId: null,
            now,
        });
        await tx.auction.update({
            where: { id: auctionId },
            data: {
                status: "CANCELLED",
                cancellationReason: "INSUFFICIENT_PARTICIPANTS",
            },
        });
        return true;
    }

    if (!isValidAuctionDurationDays(auction.durationDays)) {
        throw generateError("Stored auction duration is invalid", 500);
    }
    const startedAt = now;
    const endsAt = new Date(startedAt.getTime() + auction.durationDays * AUCTION_DAY_MS);
    await tx.auction.update({
        where: { id: auctionId },
        data: {
            status: "ACTIVE",
            startedAt,
            endsAt,
            originalEndsAt: endsAt,
        },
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
        await closeAuctionWithoutSale(tx, auction, now, "NO_QUALIFYING_BID");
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
    await upsertPendingAuctionOrder(tx, { auction, bid: highestBid });
    await settleAuctionDeposits(tx, {
        auction,
        winnerCompanyId: highestBid.companyId,
        actorUserId: highestBid.userId,
        now,
    });
    await notifyUser(tx, highestBid.userId, {
        eventKey: `auction-winner-payment:${auctionId}:${highestBid.id}`,
        type: "AUCTION_WINNER_PAYMENT_REQUIRED",
        message: "You won the auction. Pay within 72 hours to complete the purchase.",
        resourceType: "Auction",
        resourceId: auctionId,
        payload: { paymentDeadline: paymentDeadline.toISOString() },
    });
    return true;
}, { timeout: 15_000 });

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
            (deposit) =>
                deposit.companyId === defaultedBid.companyId &&
                ["PAID", "RETAINED"].includes(deposit.status)
        )
        : null;

    if (forfeitedDeposit) {
        await refundOrForfeitDeposit(tx, {
            deposit: forfeitedDeposit,
            platformWallet,
            actorUserId: defaultedBid?.userId,
            sellerCompanyId: auction.listing.companyId,
            forfeit: true,
            now,
        });
    }

    const remaining = await tx.auctionDeposit.findMany({
        where: { auctionId, status: { in: ["PAID", "RETAINED"] } },
    });
    for (const deposit of remaining) {
        await refundOrForfeitDeposit(tx, {
            deposit,
            platformWallet,
            actorUserId: defaultedBid?.userId,
            sellerCompanyId: auction.listing.companyId,
            forfeit: false,
            now,
        });
    }

    await cancelPendingAuctionOrder(tx, auctionId);
    await tx.auction.update({
        where: { id: auctionId },
        data: {
            status: "CANCELLED",
            cancellationReason: "WINNER_PAYMENT_DEADLINE_EXPIRED",
            winnerPaymentDeadline: null,
            secondBidderPaymentDeadline: null,
            offeredToBidId: null,
        },
    });
    await notifyUser(tx, defaultedBid?.userId, {
        eventKey: `auction-payment-expired:${auctionId}:${defaultedBid?.id ?? "unknown"}`,
        type: "AUCTION_PAYMENT_EXPIRED",
        message: "The auction sale was cancelled because payment was not completed within 72 hours.",
        resourceType: "Auction",
        resourceId: auctionId,
    });
    await notifyCompanyMembers(tx, auction.listing.companyId, {
        eventKey: `auction-payment-expired:${auctionId}:${defaultedBid?.id ?? "unknown"}`,
        type: "AUCTION_CANCELLED",
        message: "The auction sale was cancelled because the winning bidder did not pay within 72 hours.",
        resourceType: "Auction",
        resourceId: auctionId,
        payload: { cancellationReason: "WINNER_PAYMENT_DEADLINE_EXPIRED" },
    });
    return true;
});

const processAuctionDeadlines = async ({ db = prisma, now = new Date(), batchSize = 100 } = {}) => {
    const due = await db.auction.findMany({
        where: {
            OR: [
                { status: "SCHEDULED", startsAt: { lte: now } },
                { status: "ACTIVE", endsAt: { lte: now } },
                { status: "AWAITING_WINNER_PAYMENT", winnerPaymentDeadline: { lte: now } },
                { status: "OFFERED_TO_SECOND_BIDDER", secondBidderPaymentDeadline: { lte: now } },
            ],
        },
        select: { id: true, status: true },
        orderBy: { updatedAt: "asc" },
        take: batchSize,
    });

    let processed = 0;
    for (const auction of due) {
        if (auction.status === "SCHEDULED") {
            processed += Number(await startAuction(db, auction.id, now));
        } else if (auction.status === "ACTIVE") {
            processed += Number(await endAuction(db, auction.id, now));
        } else {
            processed += Number(await handlePaymentDeadline(db, auction.id, now));
        }
    }
    return processed;
};

const releaseMatureEscrows = async ({ db = prisma, now = new Date(), batchSize = 100 } = {}) => {
    const orders = await db.order.findMany({
        where: {
            status: "ESCROW",
            shippingStatus: { in: ["SHIPPED", "DELIVERED"] },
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

            await settleEscrowToSeller(tx, { order });

            await tx.order.update({
                where: { id: order.id },
                data: {
                    status: "COMPLETED",
                    escrowAmount: 0,
                    completedAt: now,
                },
            });

            await purgeConversationForOrder(tx, order.id);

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

const runAuctionLifecycle = async ({ db = prisma, now = new Date() } = {}) => {
    const auctionsProcessed = await processAuctionDeadlines({ db, now });
    const purchaseRequestsExpired = await expireApprovedPurchaseRequests({ db, now });
    const escrowsReleased = await releaseMatureEscrows({ db, now });
    return { auctionsProcessed, purchaseRequestsExpired, escrowsReleased };
};

export {
    ANTI_SNIPE_WINDOW_MS,
    ESCROW_PERIOD_MS,
    getParticipationExtendedStart,
    INITIAL_SCHEDULE_DELAY_MS,
    INSPECTION_FEE_BAME,
    JOIN_EXTENSION_MS,
    JOIN_EXTENSION_WINDOW_MS,
    WINNER_PAYMENT_WINDOW_MS,
    SECOND_BIDDER_PAYMENT_WINDOW_MS,
    cancelAuctionInTransaction,
    expireApprovedPurchaseRequests,
    getAuctionBids,
    getAuctionDetails,
    handlePaymentDeadline,
    decideAuctionWinnerOffer,
    joinAuction,
    listAuctions,
    listCompanyAuctions,
    payAuctionWinner,
    quoteAuctionPayment,
    placeBid,
    processAuctionDeadlines,
    releaseMatureEscrows,
    requestInspection,
    runAuctionLifecycle,
};
