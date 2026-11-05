import express from "express";


import generateAccessTokenFromRefreshToken from "../../middlewares/generateAccessTokenFromRefreshToken.js";
import { verifyAccessToken, verifyMailToken } from "../../middlewares/verifyTokens.js";
import validateSchema from "../../middlewares/validateSchema.js";


import registerController from "./register/registerController.js";
import registerSchema from "./register/registerValidator.js";

import loginController from "./login/loginController.js";
import loginSchema from "./login/loginValidator.js";

import logout from "./logout.js";

import meController from "./me/meController.js";

import forgotPasswordController from "./forgotPassword/forgotPasswordController.js";

import resetPasswordController from "./resetPassword/resetPasswordController.js";

const router = express.Router();

// Auth
router.post("/register", validateSchema(registerSchema), registerController);
router.post("/login", validateSchema(loginSchema), loginController);
router.post("/logout", logout);
router.get("/refresh-token", generateAccessTokenFromRefreshToken);
router.get("/verify-email", verifyMailToken);
router.get("/me", verifyAccessToken, meController);

// Password reset
router.post("/forget-password", forgotPasswordController);
router.post("/reset-password", resetPasswordController);

export default router;
