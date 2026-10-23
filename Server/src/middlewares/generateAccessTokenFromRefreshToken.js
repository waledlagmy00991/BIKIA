import asyncWrapper from "./asyncWrapper.js";
import { generateAccessToken } from "../utils/generateJWT.js";
import prisma from "../prismaClient.js";
import generateError from "../utils/generateError.js";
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
        }
    });
    if (!storedUser)
        throw generateError("Invalid refresh token", 400);

    await compareRefreshToken(refreshToken, storedUser.refreshToken);

    let { email, role, CompanyId } = storedUser;
    let accessToken = await generateAccessToken({ id, email, role ,companyId: storedUser.CompanyId});
    res.json({ accessToken });
});

export default generateAccessTokenFromRefreshToken;