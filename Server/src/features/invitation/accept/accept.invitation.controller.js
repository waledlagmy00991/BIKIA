import acceptInvitationService from "./accept.invitation.service.js";
import asyncWrapper from "../../../middlewares/async.wrapper.js";

const acceptInvitationController = asyncWrapper(async (req, res) => {
    const token = req.query.token;

    if (!token) {
        return res.status(400).json({
            success: false,
            message: "Invitation token is required",
        });
    }
    const invitation = await acceptInvitationService(token);

    return res.status(200).json({
        success: true,
        message: "Invitation is valid. You can continue.",
        data: invitation,
    });
});

export default acceptInvitationController;