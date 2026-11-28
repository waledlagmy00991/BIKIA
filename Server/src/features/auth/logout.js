import asyncWrapper from "../../middlewares/async.wrapper.js";
import { prisma } from "../../config/db.js";
import generateError from "../../utils/generate.error.js";
import { compareRefreshToken } from "../../utils/hashing.js";
import JWT from "jsonwebtoken";

const logout = asyncWrapper(async (req, res, next) => {
    const refreshToken = req.cookies?.refreshToken;
    if (!refreshToken)
        throw generateError("Refresh token is required", 400);
    let idFromToken = JWT.verify(refreshToken, process.env.REFRESH_TOKEN_SECRET_KEY).id;
    const user = await prisma.user.findUnique({
        where: {
            id: idFromToken
        }
    }); 
    if (!user)
        throw generateError("User not found", 404);
    let isValid = await compareRefreshToken(refreshToken, user.refreshToken);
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
        secure: true,
        sameSite: "lax",
        path: "/",
    });
    return res.status(200).json({
        success: true,
        message: "User logged out successfully"
    });
});

export default logout;
