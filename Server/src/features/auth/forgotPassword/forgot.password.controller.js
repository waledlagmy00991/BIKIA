
import asyncWrapper from "../../../middlewares/async.wrapper.js";
import forgotPasswordService from "./forgot.password.service.js";

const forgotPasswordController = asyncWrapper(
    async (req, res) => {
        const email = req.body?.email;

        const result = await forgotPasswordService(email);

        res.status(200).json({
            success: true,
            message: result.message,
        });
    }
);

export default forgotPasswordController;
