import generateError from "../../../utils/generateError.js";
import asyncWrapper from "../../../middlewares/asyncWrapper.js";
import resetPasswordService from "./resetPasswordService.js";

const resetPasswordController = asyncWrapper(async (req, res) => {
    const token = req.query.token;
    if (!token)
        throw generateError("Token is required", 400);
    const { newPassword } = req.body;
    const result = await resetPasswordService(token, newPassword);

    return res.status(200).json({
        success: true,
        message: result.message,
    });
}
);

export default resetPasswordController;