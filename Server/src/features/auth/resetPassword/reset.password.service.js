
import crypto from "node:crypto";
import bcryptjs from "bcryptjs";
import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";
import passwordSchema from "../password.validator.js";

const resetPasswordService = async (token, newPassword) => {
    const passwordResult = passwordSchema.safeParse(newPassword);
    if (!passwordResult.success) {
        throw generateError(passwordResult.error.issues[0]?.message || "A valid password is required", 400);
    }

    const hashedToken = crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");


    const user = await prisma.user.findUnique({
        where: {
            resetPasswordToken: hashedToken,
        },
    });


    if (!user || !user.resetPasswordExpiresAt || user.resetPasswordExpiresAt <= new Date()) {
        throw generateError("Invalid or expired token", 400);
    }


    const hashedPassword = await bcryptjs.hash(newPassword, 10);


    await prisma.user.update({
        where: {
            id: user.id,
        },
        data: {
            password: hashedPassword,
            resetPasswordToken: null,
            resetPasswordExpiresAt: null,
            passwordChangedAt: new Date(),
        },
    });


    return {
        message: "Password has been reset successfully",
    };
};


export default resetPasswordService;