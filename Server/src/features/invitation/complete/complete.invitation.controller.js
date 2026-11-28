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

    return res.status(200).json({
        success: true,
        message: result.message,
        data: {
            user: result.user,
            company: result.company,
            role: result.role,
        },
    });
});

export default completeInvitationController;
