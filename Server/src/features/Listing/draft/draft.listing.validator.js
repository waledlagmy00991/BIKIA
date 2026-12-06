import { z } from "zod";

const emptyToUndefined = (value) => {
    if (typeof value === "string" && value.trim() === "") return undefined;
    if (value === null) return undefined;
    return value;
};

const optionalText = (max) =>
    z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());

const optionalNumber = (max) =>
    z.preprocess(emptyToUndefined, z.coerce.number().min(0).max(max).optional());

const optionalSpecifications = z.preprocess(
    (value) => {
        if (typeof value !== "string") return value;
        const trimmed = value.trim();
        if (!trimmed) return undefined;
        try {
            return JSON.parse(trimmed);
        } catch {
            return value;
        }
    },
    z.record(z.string(), z.unknown()).optional()
);

const draftFields = {
    title: optionalText(150),
    description: optionalText(3000),
    type: z.preprocess(emptyToUndefined, z.enum(["FIXED", "DYNAMIC"]).optional()),
    price: optionalNumber(9_999_999_999.99),
    totalQuantity: optionalNumber(99_999_999_999.999),
    minimumOrderQuantity: optionalNumber(99_999_999_999.999),
    unit: optionalText(50),
    condition: optionalText(50),
    storageRequirements: optionalText(1000),
    defects: optionalText(1000),
    specifications: optionalSpecifications,
    governorate: optionalText(60),
    city: optionalText(60),
    fullAddress: optionalText(200),
    shippingResponsibility: z.preprocess(
        emptyToUndefined,
        z.enum(["SELLER", "BUYER", "ANY", "PLATFORM"]).optional()
    ),
};

const createDraftListingSchema = z.object({
    ...draftFields,
    salesMethod: z.enum(["FIXED_PRICE", "AUCTION"]).default("FIXED_PRICE"),
    categoryId: z.string().uuid("Invalid category ID"),
});

const saveDraftListingSchema = z.object(draftFields);

export { createDraftListingSchema, saveDraftListingSchema };
