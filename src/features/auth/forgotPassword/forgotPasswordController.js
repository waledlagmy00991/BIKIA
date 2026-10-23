
import asyncWrapper from "../../../middlewares/asyncWrapper.js";
import { forgotPasswordService } from "./forgotPasswordService.js";

export const forgotPasswordController = asyncWrapper(
    async (req, res) => {
        const { email } = req.body;

        const result = await forgotPasswordService(email);

        res.status(200).json({
            success: true,
            message: result.message,
        });
    }
);
