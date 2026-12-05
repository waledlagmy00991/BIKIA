import { z } from "zod";

const PHONE_RE = /^(?:\+?20|0)?1[0125]\d{8}$/;

const createAddressSchema = z.object({
  gov: z.coerce
    .number()
    .int("Governorate must be an integer index")
    .min(0, "Invalid governorate")
    .max(26, "Invalid governorate"),
  city: z.string().trim().min(1, "City is required").max(120),
  street: z.string().trim().min(1, "Street is required").max(160),
  building: z.string().trim().min(1, "Building number is required").max(60),
  details: z
    .string()
    .trim()
    .min(8, "Detailed address must be at least 8 characters")
    .max(500),
  landmark: z.string().trim().max(160).optional().nullable(),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
  phone: z
    .string()
    .trim()
    .transform((value) => value.replace(/[\s-]/g, ""))
    .refine((value) => PHONE_RE.test(value), {
      message: "Enter a valid Egyptian mobile number",
    }),
  isDefault: z.boolean().optional(),
});

const updateAddressSchema = createAddressSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Nothing to update",
  });

export { createAddressSchema, updateAddressSchema };
