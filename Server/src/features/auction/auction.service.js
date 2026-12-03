import generateError from "../../utils/generate.error.js";
import { rejectPlatformCompany } from "./platform.company.service.js";
import { normalizeMoney } from "./money.js";
import { Prisma } from "../../generated/prisma/client.ts";
import { AUCTION_DURATION_MS, INITIAL_SCHEDULE_DELAY_MS } from "./auction.lifecycle.service.js";

const calculateBidIncrement = (price) => {
    const value = normalizeMoney(price, "Auction price");
    let tier = 0;
    let threshold = new Prisma.Decimal("10000");
    while (value.greaterThanOrEqualTo(threshold)) {
        tier += 1;
        threshold = threshold.mul(10);
    }
    return 100 * (10 ** tier);
};

const calculateDeposit = (startingPrice) => {
    const value = normalizeMoney(startingPrice, "Starting price");
    const deposit = value.mul("0.075").div(10).ceil().mul(10);
    return deposit.lessThan(100) ? new Prisma.Decimal("100") : deposit;
};

const createAuctionService = async ({
    auctionData,
    listingId,
    userId,
    companyId,
    roles,
    tx,
}) => {
    if (!tx) {
        throw generateError("Auction creation requires a database transaction", 500);
    }

    const { startingPrice, reservePrice, minimumBidIncrement, startsAt, endsAt } = auctionData;
    const price = normalizeMoney(startingPrice, "Starting price");
    const increment = minimumBidIncrement !== undefined
        ? normalizeMoney(minimumBidIncrement, "Bid increment")
        : calculateBidIncrement(price);
    const requestedStart = startsAt ? new Date(startsAt) : null;
    const requestedEnd = endsAt ? new Date(endsAt) : null;
    const requestedDuration = requestedStart && requestedEnd && requestedEnd > requestedStart
        ? requestedEnd.getTime() - requestedStart.getTime()
        : AUCTION_DURATION_MS;
    const now = new Date();

    if (!listingId || price.greaterThan("9999999999.99")) {
        throw generateError("A valid listing and starting price are required", 400);
    }

    let validatedReservePrice = null;
    if (
        reservePrice !== undefined &&
        reservePrice !== null
    ) {
        validatedReservePrice = normalizeMoney(reservePrice, "Reserve price");
        if (
            validatedReservePrice.lessThan(price) ||
            validatedReservePrice.greaterThan("9999999999.99")
        ) {
            throw generateError("Reserve price must be at least the starting price", 400);
        }
    }

    await rejectPlatformCompany(tx, companyId);

    const listing = await tx.listing.findUnique({
        where: { id: listingId },
        include: { auction: true },
    });

    if (!listing) {
        throw generateError("Listing not found", 404);
    }

    if (listing.companyId !== companyId) {
        throw generateError("You are not allowed to create an auction for this listing", 403);
    }

    const isCompanyAdmin = roles?.some((role) => ["OWNER", "ADMIN"].includes(role));
    const isListingCreator = listing.createdById === userId;
    if (!isCompanyAdmin && !isListingCreator) {
        throw generateError("You are not allowed to create an auction for this listing", 403);
    }

    if (listing.salesMethod !== "AUCTION" || listing.type !== "FIXED") {
        throw generateError("Auctions require a fixed listing configured for auction sales", 400);
    }

    if (listing.auction) {
        throw generateError("An auction already exists for this listing", 409);
    }

    const publishedAt = listing.publishedAt ?? listing.createdAt ?? now;
    const scheduledStart = new Date(publishedAt.getTime() + INITIAL_SCHEDULE_DELAY_MS);
    const scheduledEnd = new Date(scheduledStart.getTime() + requestedDuration);

    return tx.auction.create({
        data: {
            listingId,
            startingPrice: price,
            reservePrice: validatedReservePrice,
            minimumBidIncrement: increment,
            depositPercentage: 7.5,
            depositAmount: calculateDeposit(price),
            startsAt: scheduledStart,
            endsAt: scheduledEnd,
            originalEndsAt: scheduledEnd,
            status: "SCHEDULED",
        },
        include: { listing: true },
    });
};

export {
    calculateBidIncrement,
    calculateDeposit,
    createAuctionService,
};
