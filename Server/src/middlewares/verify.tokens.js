import generateError from '../utils/generate.error.js';
import { prisma } from '../config/db.js';
import { generateAccessToken } from '../utils/generate.jwt.js';
import { hashRefreshToken } from '../utils/hashing.js';
import { generateRefreshToken } from '../utils/generate.jwt.js';
import asyncWrapper from '../middlewares/async.wrapper.js';
import verifyJwt from '../utils/verify.jwt.js';
const verifyAccessToken = asyncWrapper(async (req, res, next) => {
    if (!req.headers.authorization)
        throw generateError("Authorization is required", 401);
    const [scheme, token] = req.headers.authorization.split(" ");
    if (scheme !== "Bearer")
        throw generateError("Authorization must use a Bearer token", 401);
    if (!token)
        throw generateError("Access token is required", 401);
    const payload = verifyJwt(
        token,
        process.env.ACCESS_TOKEN_SECRET_KEY,
        "Access token is invalid or expired"
    );

    if (!payload || typeof payload !== "object" || !payload.userId) {
        throw generateError("Access token does not identify a user", 401);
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
        throw generateError("An active authenticated user is required", 401);
    }

    req.userData = {
        ...payload,
        userId: user.id,
        companyId: user.companyId,
        roles: user.roles.map((role) => role.name),
    };

    next();
});


const verifyMailToken = asyncWrapper(async (req, res, next) => {
    let token = req.query.token;
    if (!token)
        throw generateError("Mail token is required", 401);
    const payload = verifyJwt(
        token,
        process.env.MAIL_TOKEN_SECRET_KEY,
        "Mail token is invalid or expired"
    );
    const id = payload?.id;
    if (!id) {
        throw generateError("Mail token is invalid or expired", 401);
    }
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
        secure: true,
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

export { verifyAccessToken, verifyMailToken };