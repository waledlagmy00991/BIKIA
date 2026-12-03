import JWT from 'jsonwebtoken';
import generateError from '../utils/generate.error.js';
import { prisma } from '../config/db.js';
import { generateAccessToken } from '../utils/generate.jwt.js';
import { hashRefreshToken } from '../utils/hashing.js';
import { generateRefreshToken } from '../utils/generate.jwt.js';
import asyncWrapper from '../middlewares/async.wrapper.js';
const resolveAccessUser = async (authorization) => {
    if (!authorization) return null;
    const [scheme, token] = authorization.split(" ");
    if (scheme !== "Bearer" || !token) return null;

    let payload;
    try {
        payload = JWT.verify(token, process.env.ACCESS_TOKEN_SECRET_KEY);
    } catch {
        return null;
    }

    if (!payload || typeof payload !== "object" || !payload.userId) {
        return null;
    }

    const user = await prisma.user.findUnique({
        where: { id: payload.userId },
        select: {
            id: true,
            companyId: true,
            status: true,
            roles: { select: { name: true } },
        },
    });

    if (!user || user.status !== "ACTIVE") {
        return null;
    }

    return {
        ...payload,
        userId: user.id,
        companyId: user.companyId,
        roles: user.roles.map((role) => role.name),
    };
};

const verifyAccessToken = asyncWrapper(async (req, res, next) => {
    if (!req.headers.authorization)
        throw generateError("Authorization is required", 401);
    const [scheme, token] = req.headers.authorization.split(" ");
    if (scheme !== "Bearer")
        throw generateError("Authorization must use a Bearer token", 401);
    if (!token)
        throw generateError("Access token is required", 401);

    let payload;
    try {
        payload = JWT.verify(token, process.env.ACCESS_TOKEN_SECRET_KEY);
    } catch {
        throw generateError("Access token is invalid or expired", 401);
    }

    if (!payload || typeof payload !== "object" || !payload.userId) {
        throw generateError("Access token does not identify a user", 401);
    }

    const userData = await resolveAccessUser(req.headers.authorization);
    if (!userData) {
        throw generateError("An active authenticated user is required", 401);
    }

    req.userData = userData;

    next();
});

const optionalAccessToken = asyncWrapper(async (req, res, next) => {
    req.userData = await resolveAccessUser(req.headers.authorization);
    next();
});


const verifyMailToken = asyncWrapper(async (req, res, next) => {
    let token = req.query.token;
    if (!token)
        throw generateError("Mail token is required", 401);
    let id = JWT.verify(token, process.env.MAIL_TOKEN_SECRET_KEY).id;
    let user = await prisma.user.findUnique({
        where: {
            id: id
        },
        include: {
            roles: true,
        },
    });

    if (!user)
        throw generateError("User not found", 404);
    if (user.status === "ACTIVE")
        throw generateError("User is already verified", 400);

    const refreshToken = await generateRefreshToken({ id: user.id });
    const hashedRefreshToken = await hashRefreshToken(refreshToken);
    await prisma.user.update({
        where: { id: id },
        data: { verifyMailToken: null, status: "ACTIVE", refreshToken: hashedRefreshToken },
    });

    res.cookie("refreshToken", refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 1000 * 60 * 60 * 24 * 15, // 15 days
    })


    let accessToken = await generateAccessToken({
        userId: user.id,
        companyId: user.companyId,
        roles: user.roles.map((role) => role.name),
    });

    req.accessToken = accessToken;



    res.status(200).json({ message: "User verified successfully", accessToken: req.accessToken, refreshToken: refreshToken });
});

export { verifyAccessToken, optionalAccessToken, verifyMailToken };