import createInvitationService from "./invitation.service.js";
import asyncWrapper from "../../../middlewares/async.wrapper.js";
import sendMail from "../../../utils/send.mail.js";
import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";
import buildInvitationEmail from "../../../utils/emailTemplates/invitation.email.js";

const createInvitationController = asyncWrapper(async (req, res) => {
    const { email, roleName, lang } = req.body;

    const inviter = await prisma.user.findUnique({
        where: { id: req.userData.userId },
        select: { name: true },
    });

    if (!inviter) {
        throw generateError("Inviter not found", 404);
    }

    const { invitation, token, resent, } =
        await createInvitationService({
            email,
            roleName,
            companyId: req.userData.companyId,
            invitedById: req.userData.userId,
            inviterRoles: req.userData.roles,
        });


    const requestOrigin =
        typeof req.headers.origin === "string" && /^https?:\/\/[^/]+$/i.test(req.headers.origin)
            ? req.headers.origin
            : "";
    const clientBase = (requestOrigin || process.env.CLIENT_URL || "http://localhost:3001").replace(/\/+$/, "");
    const invitationLink = `${clientBase}/invitations/accept?token=${encodeURIComponent(token)}`;

    const { subject, html } = buildInvitationEmail({
        inviterName: inviter.name,
        roleName,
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

export default createInvitationController;