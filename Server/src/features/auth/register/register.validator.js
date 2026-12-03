import { z } from "zod";
import passwordSchema from "../password.validator.js";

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

        password: passwordSchema,
    }),
});

export default registerSchema ;