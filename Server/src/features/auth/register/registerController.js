import asyncWrapper from "../../../middlewares/asyncWrapper.js";

import registerService from "./registerService.js";

const registerController = asyncWrapper(async (req, res, next) => {
    await registerService(req.body);

    return res.status(201).json({
        status: "success",
        message: "please check your email to verify your account",
    });
});

export default registerController;