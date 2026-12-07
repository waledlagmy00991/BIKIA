import { z } from "zod";

const registerSchema = z.object({
    companyData: z.object({
        name: z.string()
            .trim()
            .min(2, "Company name must be at least 2 characters"),

        email: z.string()
            .trim()
            .email("Invalid company email"),

        phone: z.string()
            .trim()
            .min(1, "Company phone is required"),

        country: z.string()
            .trim()
            .min(1, "Country is required"),

        city: z.string()
            .trim()
            .min(1, "City is required"),

        street: z.string()
            .trim()
            .min(1, "Street is required"),

        description: z.string()
            .trim()
            .optional(),
    }),

    interestIds: z.array(z.string().uuid("Invalid category id")).max(30).optional(),

    customInterest: z.string()
        .trim()
        .max(120, "Interest must not exceed 120 characters")
        .optional(),

    userData: z.object({
        name: z.string()
            .trim()
            .min(2, "Name must be at least 2 characters"),

        email: z.string()
            .trim()
            .email("Invalid email address"),

        phone: z.string()
            .trim()
            .min(1, "Phone number is required"),

        password: z.string()
            .min(8, "Password must be at least 8 characters"),
    }),
})
    .superRefine((data, ctx) => {
        const hasCategories = (data.interestIds ?? []).length > 0;
        const hasCustom = Boolean(data.customInterest?.trim());
        if (!hasCategories && !hasCustom) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["interestIds"],
                message: "Select at least one interest",
            });
        }
    });

export default registerSchema ;