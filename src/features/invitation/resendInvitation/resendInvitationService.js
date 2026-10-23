
import { randomBytes, createHash } from "node:crypto";
import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generateError.js";

const resendInvitationService = async ({ email, companyId }) => {
    const invitation = await prisma.invitation.findFirst({
        where: {
            email,
            companyId,
            status: "PENDING",
            expiresAt: {
                gt: new Date(),
            },
        },
    });

    if (!invitation) {
        throw generateError(
            "No valid pending invitation found for this email",
            404
        );
    }

    // Generate a new raw token
    const token = randomBytes(32).toString("hex");

    // Store only the hashed token in the database
    const hashedToken = createHash("sha256")
        .update(token)
        .digest("hex");

    const updatedInvitation = await prisma.invitation.update({
        where: { id: invitation.id },
        data: { token: hashedToken },
        include: { role: true },
    });

    return {
        invitation: updatedInvitation,
        token,
    };
};

export { resendInvitationService };
