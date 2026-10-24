import {z} from "zod";

const completeInvitationSchema = z.object({
    body: z.object({
        token: z.string().min(1, "Invitation token is required"),

        name: z.string().trim().min(2, "Name must be at least 2 characters").optional(),

        phone: z.string().trim().min(1, "Phone number is required").optional(),

        password: z.string().min(8, "Password must be at least 8 characters").optional(),

        confirmTransfer: z.boolean().optional(),
    }),
});

export { completeInvitationSchema };