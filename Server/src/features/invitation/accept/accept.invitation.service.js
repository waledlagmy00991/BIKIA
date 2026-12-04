import { createHash } from "node:crypto";
import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";
import { resolveInvitationRoleTransition } from "../../../utils/role.policy.js";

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
                    email: true,
                    phone: true,
                    country: true,
                    city: true,
                    street: true,
                    description: true,
                    verificationStatus: true,
                },
            },
            role: {
                select: {
                    id: true,
                    name: true,
                },
            },
            invitedBy: {
                select: {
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
            name: true,
            companyId: true,
            company: {
                select: {
                    id: true,
                    name: true,
                },
            },
            roles: { select: { name: true } },
        },
    });

    const sameCompany = Boolean(existingUser && existingUser.companyId === invitation.company.id);
    const existingRoles = existingUser ? existingUser.roles.map((item) => item.name) : [];
    const requiresOwnerReset = Boolean(
        existingUser &&
        !sameCompany &&
        invitation.role.name === "OWNER" &&
        existingRoles.includes("OWNER")
    );
    const transition = resolveInvitationRoleTransition({
        sameCompany,
        existingRoleNames: existingRoles,
        invitedRoleName: invitation.role.name,
    });

    return {
        id: invitation.id,
        email: invitation.email,
        expiresAt: invitation.expiresAt,
        createdAt: invitation.createdAt,
        invitedByName: invitation.invitedBy?.name ?? null,
        company: invitation.company,
        role: invitation.role,
        userExists: Boolean(existingUser),
        sameCompany,
        roleTransitionMode: transition.mode,
        requiresTransferConfirmation: Boolean(existingUser && existingUser.companyId && existingUser.companyId !== invitation.company.id),
        requiresOwnerReset,
        existingCompany: existingUser?.company ?? null,
        existingRoles,
    };

}


export default acceptInvitationService;
