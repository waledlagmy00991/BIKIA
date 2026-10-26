
import crypto from "node:crypto";
import { prisma } from "../../../config/db.js";
import { sendMail } from "../../../utils/sendMail.js";
import { buildResetPasswordEmail } from "../../../utils/emailTemplates/resetPasswordEmail.js";

export const forgotPasswordService = async (email) => {
    const normalizedEmail = email.trim().toLowerCase();

    
    const user = await prisma.user.findUnique({
        where: {
            email: normalizedEmail,
        },
    });

    
    const response = {
        message:
            "If an account with this email exists, a reset link will be sent.",
    };

    if (!user) {
        return response;
    }

   
    const resetToken = crypto.randomBytes(32).toString("hex");

    
    const hashedToken = crypto.createHash("sha256").update(resetToken).digest("hex");

    
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    
    await prisma.user.update({
        where: {
            id: user.id,
        },
        data: {
            resetPasswordToken: hashedToken,
            resetPasswordExpiresAt: expiresAt,
        },
    });

    //Create the reset link
    const frontendUrl = process.env.FRONTEND_URL?.replace(/\/+$/, "");

    if (!frontendUrl) {
        throw new Error("FRONTEND_URL is not configured");
    }

    const resetLink = `${frontendUrl}/reset-password/${resetToken}`;

    
    const { subject, html } = buildResetPasswordEmail({
        userName: user.name,
        resetLink,
        lang: "en",
    });

   await sendMail(
    user.email,
    subject,
    html
  );
    
    return response;
};
