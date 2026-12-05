
import { randomBytes, createHash } from "node:crypto";
import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";
import { resolveInvitationRoleTransition } from "../../../utils/role.policy.js";

const createInvitationService = async ({ email, roleName, companyId, invitedById, inviterRoles, }) => {
    const normalizedEmail = email.trim().toLowerCase();

    const isOwner = inviterRoles.includes("OWNER");
    const isAdmin = inviterRoles.includes("ADMIN");

    if (!isOwner && !isAdmin) {
        throw generateError("You are not allowed to send invitations", 403);
    }

    const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { verificationStatus: true, isPlatformAccount: true },
    });
    if (company?.isPlatformAccount) {
        throw generateError("The platform company cannot invite marketplace members", 403);
    }
    if (!company || company.verificationStatus !== "VERIFIED") {
        throw generateError("Your company must be verified to send invitations", 403);
    }

    const existingRole = await prisma.role.findUnique({
        where: { name: roleName },
    });
     if (!existingRole) {
        throw generateError("Invalid role", 400);
    }
     if (["SITE_ADMIN", "SUPPORT_TEAM"].includes(existingRole.name)) {
         throw generateError("This platform role cannot be granted through a company invitation", 403);
     }

    if (!isOwner && ["ADMIN", "OWNER"].includes(existingRole.name)) {
        throw generateError("You are not allowed to invite this role", 403);
    }

    let existingUser = await prisma.user.findUnique({
        where: { email: normalizedEmail },
        include: { roles: true },
    });

    if (existingUser?.roles.some((role) => ["SITE_ADMIN", "SUPPORT_TEAM"].includes(role.name))) {
        throw generateError("Platform role users cannot join a company through invitations", 403);
    }

    if (
        existingUser &&
        existingUser.companyId === companyId &&
        existingUser.status !== "INACTIVE"
    ) {
        resolveInvitationRoleTransition({
            sameCompany: true,
            existingRoleNames: existingUser.roles.map((role) => role.name),
            invitedRoleName: existingRole.name,
        });
    }

    const existingInvitation = await prisma.invitation.findFirst({
        where: {
            email: normalizedEmail,
            companyId,
            roleId: existingRole.id,
            status: "PENDING",
        },
        orderBy: { createdAt: "desc" },
    });

    const now = new Date();
    // check if there is invitation and not expired
    if (existingInvitation && existingInvitation.expiresAt > now) {
        const token = randomBytes(32).toString("hex");
        const tokenHash = createHash("sha256").update(token).digest("hex");

        const invitation = await prisma.invitation.update({
            where: { id: existingInvitation.id },
            data: { token: tokenHash, expiresAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000) /*3days*/ },
            include: { role: true },
        });

        return {
            invitation,
            token,
            resent: true,
        };
    }


    const token = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const expiresAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);

    const invitation = await prisma.invitation.create({
        data: {
            email: normalizedEmail,
            token: tokenHash,
            expiresAt,
            companyId,
            invitedById,
            roleId: existingRole.id,
        },
        include: { role: true },
    });

    return {
        invitation,
        token,
        resent: false,
    };
};

export default createInvitationService;
