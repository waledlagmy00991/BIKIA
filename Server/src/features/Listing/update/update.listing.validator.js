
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

export const updateListingSchema = z
    .object({
        title: optionalText,

        description: optionalText,

        price: optionalPositiveNumber,

        totalQuantity: optionalPositiveNumber,

        minimumOrderQuantity: optionalPositiveNumber,

        unit: optionalText,

        condition: optionalText,

        storageRequirements: optionalNullableText,

        defects: optionalNullableText,

        specifications: z.unknown().optional(),

        governorate: optionalText,

        city: optionalText,

        fullAddress: optionalNullableText,

        shippingResponsibility: z.enum(["SELLER", "BUYER", "ANY", "PLATFORM"]).optional(),

        mediaToDelete: z.string().optional(),
    })
    .strict();
