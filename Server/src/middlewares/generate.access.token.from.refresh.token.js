import asyncWrapper from "./async.wrapper.js";
import { generateAccessToken } from "../utils/generate.jwt.js";
import { prisma } from "../config/db.js";
import generateError from "../utils/generate.error.js";
import { compareRefreshToken } from "../utils/hashing.js";
import JWT from "jsonwebtoken";

let generateAccessTokenFromRefreshToken = asyncWrapper(async (req, res, next) => {
    let refreshToken = req.cookies.refreshToken;

    if (!refreshToken)
        throw generateError("No refresh token provided you should login again", 400);

    let id = JWT.verify(refreshToken, process.env.REFRESH_TOKEN_SECRET_KEY).id;

    const storedUser = await prisma.user.findUnique({
        where: {
            id: id 
        },
        include: {
            roles: true,
        },
    });
    if (!storedUser)
        throw generateError("Invalid refresh token", 400);

    await compareRefreshToken(refreshToken, storedUser.refreshToken);

    let accessToken = await generateAccessToken({
        userId: storedUser.id,
        companyId: storedUser.companyId,
        roles: storedUser.roles.map((role) => role.name),
    });
    res.json({ success: true, message: "Access token generated successfully", accessToken });
});

export default generateAccessTokenFromRefreshToken;