import { Prisma } from "../../generated/prisma/client.ts";
import generateError from "../../utils/generate.error.js";

const Decimal = Prisma.Decimal;

const parsePositiveDecimal = (value, { label, maxScale }) => {
    if (
        (typeof value !== "string" && typeof value !== "number" && !(value instanceof Decimal)) ||
        (typeof value === "number" && !Number.isFinite(value)) ||
        (typeof value === "string" && !/^\d+(?:\.\d+)?$/.test(value.trim()))
    ) {
        throw generateError(`${label} must be a positive decimal value`, 400);
    }

    let decimal;
    try {
        decimal = new Decimal(value);
    } catch {
        throw generateError(`${label} must be a positive decimal value`, 400);
    }

    if (!decimal.isFinite() || decimal.lessThanOrEqualTo(0) || decimal.decimalPlaces() > maxScale) {
        throw generateError(`${label} must be positive with at most ${maxScale} decimal places`, 400);
    }

    return decimal;
};

const normalizeMoney = (value, label = "Amount") =>
    parsePositiveDecimal(value, { label, maxScale: 2 });

const normalizeQuantity = (value, label = "Quantity") =>
    parsePositiveDecimal(value, { label, maxScale: 3 });

const toDecimal = (value) => new Decimal(value);

const calculateOrderTotal = (quantity, unitPrice) =>
    normalizeQuantity(quantity)
        .mul(normalizeMoney(unitPrice, "Unit price"))
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

const sameMoney = (left, right) =>
    toDecimal(left).equals(toDecimal(right));

export {
    calculateOrderTotal,
    normalizeMoney,
    normalizeQuantity,
    sameMoney,
    toDecimal,
};
