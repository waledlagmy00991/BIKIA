import { createInvitationService } from "./invitationService.js";
import asyncWrapper from "../../middlewares/asyncWrapper.js";
import { sendMail } from "../../utils/sendMail.js";
import { prisma } from "../../config/db.js";
import generateError from "../../utils/generateError.js";
import { buildInvitationEmail } from "../../utils/emailTemplates/invitationEmail.js";

const createInvitationController = asyncWrapper(async (req, res) => {
    const { email, roleId, lang } = req.body;

    const { invitation, token, resent,} =
        await createInvitationService({
            email,
            roleId,
            companyId: req.user.companyId,
            invitedById: req.user.userId,
            inviterRoles: req.user.roles,
        });

    const inviter = await prisma.user.findUnique({
        where: { id: req.user.userId },
        select: { name: true },
    });

    const role = await prisma.role.findUnique({
        where: { id: roleId },
        select: { name: true },
    });

    if (!inviter) {
        throw generateError("Inviter not found", 404);
    }

    if (!role) {
        throw generateError("Invalid role", 400);
    }

    const invitationLink = `${process.env.FRONTEND_URL}/accept-invitation?token=${encodeURIComponent(token)}`;

    const { subject, html } = buildInvitationEmail({
        inviterName: inviter.name,
        roleName: role.name,
        invitationLink,
        lang: lang === "ar" ? "ar" : "en",
    });

    await sendMail(invitation.email, subject, html);

    return res.status(201).json({
        success: true,
        message: resent
            ? "Invitation email resent successfully"
            : "Invitation created and email sent successfully",
        data: {
            id: invitation.id,
            email: invitation.email,
            status: invitation.status,
            expiresAt: invitation.expiresAt,
        },
    });
});

export { createInvitationController };