
import generateError from "../../utils/generate.error.js";

// Calculate the minimum bid increment based on the current price tier
const calculateBidIncrement = (price) => {
    if (price < 10_000) return 100;
    if (price < 100_000) return 1_000;
    if (price < 1_000_000) return 10_000;
    if (price < 10_000_000) return 100_000;
    if (price < 100_000_000) return 1_000_000;
    if (price < 1_000_000_000) return 10_000_000;

    return 100_000_000;
};

// Calculate deposit: 7.5% rounded UP to nearest 100
const calculateDeposit = (startingPrice) => {
    return Math.max(
        100,
        Math.ceil((startingPrice * 0.075) / 100) * 100
    );
};

const createAuctionService = async ({
    auctionData,
    listingId,
    userId,
    companyId,
    roles,
    tx
}) => {
    const {
        startingPrice,
        reservePrice,
    } = auctionData;

    const db = tx

    // Basic validation
    if (!listingId || !startingPrice || !startsAt || !endsAt) {
        throw generateError("Required auction data is missing", 400);
    }

    if (!Number.isFinite(Number(startingPrice)) || Number(startingPrice) <= 0) {
        throw generateError("Starting price must be greater than zero", 400);
    }

    if (
        reservePrice !== undefined &&
        reservePrice !== null &&
        (
            !Number.isFinite(Number(reservePrice)) ||
            Number(reservePrice) < Number(startingPrice)
        )
    ) {
        throw generateError("Reserve price cannot be less than starting price", 400);
    }


    // Check that the listing exists
    const listing = await db.listing.findUnique({
        where: { id: listingId },
        include: {
            auction: true,
        },
    });

    if (!listing) {
        throw generateError("Listing not found", 404);
    }

    // Check company ownership
    if (listing.companyId !== companyId) {
        throw generateError("You are not allowed to create an auction for this listing", 403);
    }

    // Check user authorization
    const isCompanyAdmin = roles?.some((role) =>
        ["OWNER", "ADMIN"].includes(role)
    );

    const isListingCreator = listing.createdById === userId;

    if (!isCompanyAdmin && !isListingCreator) {
        throw generateError("You are not allowed to create an auction for this listing", 403);
    }

    // Check listing eligibility
    if (listing.salesMethod !== "AUCTION") {
        throw generateError("This listing is not configured for auction", 400);
    }

    if (listing.type !== "FIXED") {
        throw generateError("Dynamic listings cannot be auctioned", 400);
    }

    if (listing.auction) {
        throw generateError("An auction already exists for this listing", 409);
    }

    // Calculate server-controlled values
    const depositPercentage = 7.5;
    const depositAmount = calculateDeposit(Number(startingPrice));
    const minimumBidIncrement = calculateBidIncrement(Number(startingPrice));

    // Create auction
    const auction = await db.auction.create({
        data: {
            listingId,
            startingPrice: Number(startingPrice),
            reservePrice:
                reservePrice === undefined || reservePrice === null
                    ? null
                    : Number(reservePrice),
            minimumBidIncrement,
            depositPercentage,
            depositAmount,
            status: "SCHEDULED",
        },
        include: {
            listing: true,
        },
    });

    return auction;
};

export { createAuctionService };
