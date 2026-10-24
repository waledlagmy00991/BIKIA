
import asyncWrapper from "../../../middlewares/asyncWrapper.js";
import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generateError.js";
import { sendMail } from "../../../utils/sendMail.js";
import { buildInvitationEmail } from "../../../utils/emailTemplates/invitationEmail.js";
import { resendInvitationService } from "./resendInvitationService.js";

const resendInvitationController = asyncWrapper(async (req, res) => {
    const { email, lang } = req.body;

    const { invitation, token } = await resendInvitationService({
        email,
        companyId: req.user.companyId,
    });

    const inviter = await prisma.user.findUnique({
        where: { id: req.user.userId },
        select: { name: true },
    });

    if (!inviter) {
        throw generateError("Inviter not found", 404);
    }

    const invitationLink =
        `${process.env.FRONTEND_URL}/accept-invitation?token=${encodeURIComponent(token)}`;

    const { subject, html } = buildInvitationEmail({
        inviterName: inviter.name,
        roleName: invitation.role.name,
        invitationLink,
        lang: lang === "ar" ? "ar" : "en",
    });

    await sendMail(invitation.email, subject, html);

    return res.status(200).json({
        success: true,
        message: "Invitation email resent successfully",
        data: {
            id: invitation.id,
            email: invitation.email,
            status: invitation.status,
            expiresAt: invitation.expiresAt,
        },
    });
});

export { resendInvitationController };
