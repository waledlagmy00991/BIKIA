import { createHash } from "node:crypto";
import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";

const acceptInvitationService = async (token) => {

    if (!token) { throw generateError("Invitation token is required", 400) };
    const tokenHash = createHash("sha256").update(token).digest("hex");

    const invitation = await prisma.invitation.findUnique({
        where: {
            token: tokenHash,
        },
        include: {
            company: {
                select: {
                    id: true,
                    name: true,
                    verificationStatus: true,
                },
            },
            role: {
                select: {
                    id: true,
                    name: true,
                },
            },
        },
    });

    if (!invitation) { throw generateError("Invalid invitation token", 404); }


    if (invitation.status !== "PENDING") {
        throw generateError("This invitation is no longer valid", 400);
    }
    
    if (invitation.expiresAt <= new Date()) {
        throw generateError("Invitation has expired", 400);
    }

    if (invitation.company.verificationStatus !== "VERIFIED") {
        throw generateError("The inviting company is not verified", 403);
    }

    const existingUser = await prisma.user.findUnique({
        where: { email: invitation.email },
        select: {
            id: true,
            companyId: true,
            roles: { select: { name: true } },
        },
    });

    return {
        id: invitation.id,
        email: invitation.email,
        expiresAt: invitation.expiresAt,
        company: invitation.company,
        role: invitation.role,
        userExists: Boolean(existingUser),
        sameCompany: Boolean(existingUser && existingUser.companyId === invitation.company.id),
        requiresTransferConfirmation: Boolean(existingUser && existingUser.companyId !== invitation.company.id),
        existingRoles: existingUser ? existingUser.roles.map((item) => item.name) : [],
    };

}


export default acceptInvitationService;