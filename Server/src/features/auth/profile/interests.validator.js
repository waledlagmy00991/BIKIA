import { z } from "zod";

const uuid = z.string().uuid("Invalid category id");

const updateInterestsSchema = z
    .object({
        categoryIds: z.array(uuid).max(30).optional(),
        customInterest: z
            .string()
            .trim()
            .max(120, "Interest must not exceed 120 characters")
            .optional(),
    })
    .refine(
        (data) =>
            data.categoryIds !== undefined ||
            (data.customInterest !== undefined && data.customInterest.trim().length > 0),
        { message: "Nothing to update" },
    );

const requestInterestSchema = z.object({
    name: z
        .string()
        .trim()
        .min(2, "Interest name must be at least 2 characters")
        .max(120, "Interest name must not exceed 120 characters"),
});

export { requestInterestSchema, updateInterestsSchema };
