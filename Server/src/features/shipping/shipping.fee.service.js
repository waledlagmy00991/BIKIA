import { randomBytes } from "crypto";
import { toDecimal } from "../auction/money.js";

const DEFAULT_RATE_KEY = "*";

const normalizeKey = (value) => String(value ?? "").trim().toLowerCase();

const newTrackingToken = () => randomBytes(9).toString("base64url");

const resolvePlatformShippingFee = async (tx, listing) => {
    if (listing?.shippingResponsibility !== "PLATFORM") {
        return toDecimal(0);
    }

    const target = normalizeKey(listing.governorate);
    const rates = await tx.shippingRate.findMany({
        select: { country: true, fee: true },
    });
    const exact = rates.find((rate) => normalizeKey(rate.country) === target);
    const fallback = rates.find((rate) => normalizeKey(rate.country) === DEFAULT_RATE_KEY);
    const fee = exact ?? fallback;

    return fee ? toDecimal(fee.fee.toString()) : toDecimal(0);
};

export { DEFAULT_RATE_KEY, newTrackingToken, resolvePlatformShippingFee };
