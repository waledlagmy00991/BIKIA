import generateError from "../../../utils/generate.error.js";
import asyncWrapper from "../../../middlewares/async.wrapper.js";
import resetPasswordService from "./reset.password.service.js";
import passwordSchema from "../password.validator.js";

const resetPasswordController = asyncWrapper(async (req, res) => {
    const token = req.query.token;
    if (!token)
        throw generateError("Token is required", 400);
    const newPassword = req.body?.newPassword;
    const passwordResult = passwordSchema.safeParse(newPassword);
    if (!passwordResult.success) {
        throw generateError(passwordResult.error.issues[0]?.message || "A valid password is required", 400);
    }
    const result = await resetPasswordService(token, newPassword);

    return res.status(200).json({
        success: true,
        message: result.message,
    });
}
);

export default resetPasswordController;