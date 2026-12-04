import asyncWrapper from "./async.wrapper.js";
import { generateAccessToken } from "../utils/generate.jwt.js";
import { prisma } from "../config/db.js";
import generateError from "../utils/generate.error.js";
import { compareRefreshToken } from "../utils/hashing.js";
import verifyJwt from "../utils/verify.jwt.js";

let generateAccessTokenFromRefreshToken = asyncWrapper(async (req, res, next) => {
    let refreshToken = req.cookies?.refreshToken;

    if (!refreshToken)
        throw generateError("No refresh token provided you should login again", 401);

    const payload = verifyJwt(
        refreshToken,
        process.env.REFRESH_TOKEN_SECRET_KEY,
        "Refresh token is invalid or expired"
    );
    const id = payload?.id;
    if (!id) {
        throw generateError("Invalid refresh token", 401);
    }

    const storedUser = await prisma.user.findUnique({
        where: {
            id: id 
        },
        include: {
            roles: true,
        },
    });
    if (!storedUser || !storedUser.refreshToken)
        throw generateError("Invalid refresh token", 401);
    if (storedUser.status !== "ACTIVE") {
        throw generateError("An active authenticated user is required", 401);
    }

    await compareRefreshToken(refreshToken, storedUser.refreshToken);

    let accessToken = await generateAccessToken({
        userId: storedUser.id,
        companyId: storedUser.companyId,
        roles: storedUser.roles.map((role) => role.name),
    });
    res.json({ success: true, message: "Access token generated successfully", accessToken });
});

export default generateAccessTokenFromRefreshToken;