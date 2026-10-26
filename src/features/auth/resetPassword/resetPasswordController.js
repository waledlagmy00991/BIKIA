
import asyncWrapper from "../../../middlewares/asyncWrapper.js";
import { resetPasswordService } from "./resetPasswordService.js";

export const resetPasswordController = asyncWrapper(
    async (req, res) => {
        const { token } = req.params;
        const { newPassword } = req.body;

        const result = await resetPasswordService(
            token,
            newPassword
        );

        res.status(200).json({
            success: true,
            message: result.message,
        });
    }
);
