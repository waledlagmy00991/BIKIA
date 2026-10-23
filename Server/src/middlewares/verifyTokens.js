import JWT from 'jsonwebtoken';
import generateError from '../utils/generateError.js';
import prisma from '../prismaClient.js';
import { generateAccessToken } from '../utils/generateJWT.js';
import { hashRefreshToken } from '../utils/hashing.js';
import { generateRefreshToken } from '../utils/generateJWT.js';
import asyncWrapper from '../middlewares/asyncWrapper.js';
const verifyAccessToken = asyncWrapper(async (req, res, next) => {
    if (!req.headers.authorization)
        throw generateError("Authorization is required", 401);
    let token = req.headers.authorization.split(' ')[1];
    if (!token)
        throw generateError("Access token is required", 401);
    let payload = JWT.verify(token, process.env.ACCESS_TOKEN_SECRET_KEY);

    req.userData = payload;


    next();
});


const verifyMailToken = asyncWrapper(async (req, res, next) => {
    let token = req.query.token;
    console.log(token);
    if (!token)
        throw generateError("Mail token is required", 401);
    let id = JWT.verify(token, process.env.MAIL_TOKEN_SECRET_KEY).id;
    let user = await prisma.user.findUnique({
        where: {
            id: id
        }
    });

    if (!user)
        throw generateError("User not found", 404);
    if (user.status === "ACTIVE")
        throw generateError("User is already verified", 400);

    const refreshToken = await generateRefreshToken({ id: user.id });
    const hashedRefreshToken = await hashRefreshToken(refreshToken);
    console.log("refreshToken from verifyMailToken =>", refreshToken);
    console.log("user.id from verifyMailToken =>", user.id);
    await prisma.user.update({
        where: { id: id },
        data: { verifyMailToken: null, status: "ACTIVE", refreshToken: hashedRefreshToken },
    });

    res.cookie("refreshToken", refreshToken, {  
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        path: "/",
        maxAge: 1000 * 60 * 60 * 24 * 15, // 15 days
    })  


    let accessToken = await generateAccessToken({
        id: user.id,
        role: user.role,
        companyId: user.CompanyId,
        email: user.email,
    });

    req.accessToken = accessToken;



    res.status(200).json({ message: "User verified successfully", accessToken: req.accessToken });
});

export { verifyAccessToken, verifyMailToken };