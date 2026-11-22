import { z } from "zod";

const optionalText = z.string().trim().min(1).optional();

const optionalNullableText = z
    .string()
    .trim()
    .min(1)
    .nullable()
    .optional();

const optionalPositiveNumber = z.coerce
    .number()
    .finite()
    .positive()
    .optional();

export const updateListingSchema = z.object({
    // Basic listing details
    title: optionalText,
    description: optionalText,
    price: optionalPositiveNumber,

    // Quantities
    minimumOrderQuantity: optionalPositiveNumber,
    availableQuantity: optionalPositiveNumber,

    // Material details
    unit: optionalText,
    condition: optionalText,
    storageRequirements: optionalNullableText,
    defects: optionalNullableText,
    specifications: z.unknown().optional(),

    // Location
    governorate: optionalText,
    city: optionalText,
    fullAddress: optionalNullableText,

    // Shipping
    shippingResponsibility: optionalText,

    // Media
    mediaToDelete: z.string().optional(),
}).strict();
