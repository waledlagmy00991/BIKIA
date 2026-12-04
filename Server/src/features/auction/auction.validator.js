import { z } from "zod";
import { createListingSchema } from "../Listing/create/listing.validator.js";
import generateError from "../../utils/generate.error.js";

const auctionDataSchema = z.object({
    startingPrice: z.coerce.number().positive().max(9_999_999_999.99),
    reservePrice: z.union([
        z.coerce.number().positive().max(9_999_999_999.99),
        z.null(),
    ]).optional(),
    minimumBidIncrement: z.coerce.number().positive().max(9_999_999_999.99).optional(),
    startsAt: z.string().datetime().optional(),
    endsAt: z.string().datetime().optional(),
}).superRefine((auction, context) => {
    if (
        auction.reservePrice !== undefined &&
        auction.reservePrice !== null &&
        auction.reservePrice < auction.startingPrice
    ) {
        context.addIssue({
            code: "custom",
            path: ["reservePrice"],
            message: "Reserve price must be at least the starting price",
        });
    }
    if (auction.startsAt && auction.endsAt && Date.parse(auction.endsAt) <= Date.parse(auction.startsAt)) {
        context.addIssue({
            code: "custom",
            path: ["endsAt"],
            message: "Auction end time must be after start time",
        });
    }
});

const validateAuctionCreation = (req, res, next) => {
    try {
        const listingInput = JSON.parse(req.body?.listingData);
        const auctionInput = JSON.parse(req.body?.auctionData);

        if (
            !listingInput ||
            typeof listingInput !== "object" ||
            Array.isArray(listingInput) ||
            !auctionInput ||
            typeof auctionInput !== "object" ||
            Array.isArray(auctionInput)
        ) {
            throw generateError("listingData and auctionData must be JSON objects", 400);
        }

        if (listingInput.salesMethod !== "AUCTION") {
            throw generateError("Auction listings must use the AUCTION sales method", 400);
        }

        const auctionResult = auctionDataSchema.safeParse(auctionInput);
        if (!auctionResult.success) {
            throw generateError(auctionResult.error.issues[0]?.message || "Invalid auction data", 400);
        }

        const listingResult = createListingSchema.safeParse({
            ...listingInput,
            price: auctionResult.data.startingPrice,
            type: "FIXED",
        });

        if (!listingResult.success) {
            throw generateError(listingResult.error.issues[0]?.message || "Invalid listing data", 400);
        }

        req.validatedListingData = listingResult.data;
        req.validatedAuctionData = auctionResult.data;
        next();
    } catch (error) {
        if (error instanceof SyntaxError) {
            return next(generateError("listingData and auctionData must contain valid JSON", 400));
        }
        return next(error);
    }
};

export { auctionDataSchema, validateAuctionCreation };
