import asyncWrapper from "../../middlewares/async.wrapper.js";
import { prisma } from "../../config/db.js";
import generateError from "../../utils/generate.error.js";
import { compareRefreshToken } from "../../utils/hashing.js";
import verifyJwt from "../../utils/verify.jwt.js";

const logout = asyncWrapper(async (req, res, next) => {
    const refreshToken = req.cookies?.refreshToken;
    if (!refreshToken)
        throw generateError("Refresh token is required", 400);
    const payload = verifyJwt(
        refreshToken,
        process.env.REFRESH_TOKEN_SECRET_KEY,
        "Refresh token is invalid or expired"
    );
    const idFromToken = payload?.id;
    if (!idFromToken) {
        throw generateError("Invalid refresh token", 401);
    }
    const user = await prisma.user.findUnique({
        where: {
            id: idFromToken
        }
    });
    if (!user)
        throw generateError("User not found", 404);

    let isValid = false;
    if (user.refreshToken) {
        isValid = await compareRefreshToken(refreshToken, user.refreshToken).catch(() => false);
    }
    if (!isValid)
        throw generateError("Invalid refresh token", 401);

    await prisma.user.update({
        where: {
            id: idFromToken
        },
        data: {
            refreshToken: null,
        }
    });
    res.clearCookie("refreshToken", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
    });
    return res.status(200).json({
        success: true,
        message: "User logged out successfully"
    });
});

export default logout;
