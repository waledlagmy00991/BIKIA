
import { z } from "zod";

const createListingSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Listing title is required")
      .max(150, "Listing title must not exceed 150 characters"),

    description: z
      .string()
      .trim()
      .min(30, "Listing description is required")
      .max(3000, "Listing description must not exceed 3000 characters"),

    type: z.enum(["FIXED", "DYNAMIC"]),

    salesMethod: z.enum(["FIXED_PRICE", "AUCTION"]).default("FIXED_PRICE"),

    price: z.coerce
      .number()
      .positive("Price must be greater than zero"),

    totalQuantity: z.coerce
      .number()
      .positive("Total quantity must be greater than zero"),

    minimumOrderQuantity: z.coerce
      .number()
      .positive("Minimum order quantity must be greater than zero")
      .optional(),

    unit: z
      .string()
      .trim()
      .min(1, "Unit is required"),

    condition: z
      .string()
      .trim()
      .min(1, "Material condition is required"),

    storageRequirements: z.string().optional(),

    defects: z.string().optional(),

    specifications: z.preprocess((val) => {
      if (typeof val === "string") {
        const trimmed = val.trim();
        if (!trimmed) return undefined;
        try {
          return JSON.parse(trimmed);
        } catch {
          return val;
        }
      }
      return val;
    }, z.record(z.string(), z.unknown()).optional()),

    governorate: z
      .string()
      .trim()
      .min(1, "Governorate is required"),

    city: z
      .string()
      .trim()
      .min(1, "City is required"),

    fullAddress: z
      .string()
      .trim()
      .min(1, "Full address is required"),

    shippingResponsibility: z.enum([
      "SELLER",
      "BUYER",
      "ANY",
      "PLATFORM",
    ]),

    categoryId: z.string().uuid("Invalid category ID"),
  })
  .superRefine((data, ctx) => {
    //Dynamic listing must have a minimum order quantity(in dynamic only)
    if(data.type === "DYNAMIC"){
      if(data.minimumOrderQuantity === undefined){
        ctx.addIssue({
          code: "custom",
          path: ["minimumOrderQuantity"],
          message: "Minimum order quantity is required for dynamic listings",
        });
      }else if(data.minimumOrderQuantity > data.totalQuantity){
        ctx.addIssue({
          code: "custom",
          path: ["minimumOrderQuantity"],
          message: "Minimum order quantity cannot exceed total quantity",
        });
      }
    }

     // Fixed listing does not need a minimum order quantity
     if(data.type === "FIXED" && data.minimumOrderQuantity !== undefined){
      ctx.addIssue({
        code: "custom",
        path: ["minimumOrderQuantity"],
        message: "Minimum order quantity is not allowed for fixed listings",
      });
     }
  })

export { createListingSchema };
