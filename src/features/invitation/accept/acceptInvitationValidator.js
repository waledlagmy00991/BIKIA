
import { z } from "zod";

const acceptInvitationSchema = z.object({
    body: z.object({
        token: z.string().min(1, "Invitation token is required"),
    }),
});

export { acceptInvitationSchema };
