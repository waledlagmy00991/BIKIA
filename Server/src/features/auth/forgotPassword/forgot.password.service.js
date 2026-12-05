import crypto from "node:crypto";
import { prisma } from "../../../config/db.js";
import sendMail from "../../../utils/send.mail.js";
import buildResetPasswordEmail from "../../../utils/emailTemplates/reset.password.email.js";
import generateError from "../../../utils/generate.error.js";

 const forgotPasswordService = async (email) => {
    const normalizedEmail = email.trim().toLowerCase();


    const user = await prisma.user.findUnique({
        where: {
            email: normalizedEmail,
        },
    });


    

    if (!user) {        
        throw generateError("User not found", 404); 
    }


    const resetToken = crypto.randomBytes(32).toString("hex");


    const hashedToken = crypto.createHash("sha256").update(resetToken).digest("hex");


    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes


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
    const ClientUrl = process.env.CLIENT_URL?.replace(/\/+$/, "");

    if (!ClientUrl) {
        throw new Error("CLIENT_URL is not configured");
    }

    const resetLink = `${ClientUrl}/api/auth/reset-password?token=${resetToken}`;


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
            
    return {
        message: "Reset link sent to your email",
    };
};


export default forgotPasswordService;