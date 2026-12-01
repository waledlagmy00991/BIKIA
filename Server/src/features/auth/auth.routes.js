import express from "express";


import generateAccessTokenFromRefreshToken from "../../middlewares/generate.access.token.from.refresh.token.js";
import { verifyAccessToken, verifyMailToken } from "../../middlewares/verify.tokens.js";
import validateSchema from "../../middlewares/validate.schema.js";


import registerController from "./register/register.controller.js";
import registerSchema from "./register/register.validator.js";

import loginController from "./login/login.controller.js";
import loginSchema from "./login/login.validator.js";

import logout from "./logout.js";

import meController from "./me/me.controller.js";

import forgotPasswordController from "./forgotPassword/forgot.password.controller.js";

import resetPasswordController from "./resetPassword/reset.password.controller.js";

import companyVerificationRoutes from "./companyVerification/company.verification.routes.js";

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

// Company Verification
router.use("/company-verification", companyVerificationRoutes);

export default router;
