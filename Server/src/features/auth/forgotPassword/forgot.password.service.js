import crypto from "node:crypto";
import { prisma } from "../../../config/db.js";
import sendMail from "../../../utils/send.mail.js";
import buildResetPasswordEmail from "../../../utils/emailTemplates/reset.password.email.js";

const PUBLIC_RESET_RESPONSE = "If an account exists for this email, a password reset link has been sent";

const forgotPasswordService = async (
    email,
    {
        db = prisma,
        sendMailImpl = sendMail,
        env = process.env,
    } = {}
) => {
    if (typeof email !== "string" || !email.trim()) {
        return { message: PUBLIC_RESET_RESPONSE };
    }

    const normalizedEmail = email.trim().toLowerCase();
    let user;
    try {
        user = await db.user.findUnique({
            where: { email: normalizedEmail },
        });
    } catch {
        return { message: PUBLIC_RESET_RESPONSE };
    }

    if (!user) {
        return { message: PUBLIC_RESET_RESPONSE };
    }


    const resetToken = crypto.randomBytes(32).toString("hex");


    const hashedToken = crypto.createHash("sha256").update(resetToken).digest("hex");


    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes


    try {
        await db.user.update({
            where: {
                id: user.id,
            },
            data: {
                resetPasswordToken: hashedToken,
                resetPasswordExpiresAt: expiresAt,
            },
        });
    } catch {
        return { message: PUBLIC_RESET_RESPONSE };
    }

    //Create the reset link
    const ClientUrl = env.CLIENT_URL?.replace(/\/+$/, "");

    if (!ClientUrl) {
        return { message: PUBLIC_RESET_RESPONSE };
    }

    const resetLink = `${ClientUrl}/api/auth/reset-password?token=${resetToken}`;


    const { subject, html } = buildResetPasswordEmail({
        userName: user.name,
        resetLink,
        lang: "en",
    });

    try {
        await sendMailImpl(user.email, subject, html);
    } catch {
        // Do not reveal whether an account exists or whether email delivery succeeded.
    }
            
    return {
        message: PUBLIC_RESET_RESPONSE,
    };
};


export default forgotPasswordService;