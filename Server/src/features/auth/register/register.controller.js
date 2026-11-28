import asyncWrapper from "../../../middlewares/async.wrapper.js";

import registerService from "./register.service.js";

const registerController = asyncWrapper(async (req, res, next) => {
    await registerService(req.body);

    return res.status(201).json({
        status: "success",
        message: "please check your email to verify your account",
    });
});

export default registerController;