import completeInvitationService from "./complete.invitation.service.js";
import asyncWrapper from "../../../middlewares/async.wrapper.js";

const completeInvitationController = asyncWrapper(async (req, res) => {
    const {
        token,
        name,
        phone,
        password,
        confirmTransfer,
    } = req.body;

    const result = await completeInvitationService({
        token,
        name,
        phone,
        password,
        confirmTransfer,
    });

    res.cookie("refreshToken", result.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 1000 * 60 * 60 * 24 * 15,
    });

    return res.status(200).json({
        success: true,
        message: result.message,
        data: {
            accessToken: result.accessToken,
            user: result.user,
            company: result.company,
            role: result.role,
            roles: result.roles,
        },
    });
});

export default completeInvitationController;
