
import { z } from "zod";

const resendInvitationSchema = z.object({
    email: z.string().trim().email(
        "Please provide a valid email address"
    ),
    lang: z.enum(["ar", "en"]).optional(),
});

export { resendInvitationSchema };
