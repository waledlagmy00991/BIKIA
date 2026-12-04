import { z } from "zod";

const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(120, "Name must not exceed 120 characters")
      .optional(),

    bio: z
      .string()
      .trim()
      .max(600, "Bio must not exceed 600 characters")
      .optional(),

    interests: z
      .string()
      .trim()
      .max(300, "Interests must not exceed 300 characters")
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Nothing to update",
  });

export { updateProfileSchema };
