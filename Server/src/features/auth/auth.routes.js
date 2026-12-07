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

import updateProfileController from "./profile/update.profile.controller.js";
import uploadAvatarController from "./profile/upload.avatar.controller.js";
import { updateProfileSchema } from "./profile/profile.validator.js";
import {
  getProfileInterestsController,
  requestProfileInterestController,
  updateProfileInterestsController,
} from "./profile/interests.controller.js";
import { requestInterestSchema, updateInterestsSchema } from "./profile/interests.validator.js";
import {
  listAddresses,
  createAddress,
  updateAddress,
  setDefaultAddress,
  deleteAddress,
} from "./addresses/address.controller.js";
import {
  createAddressSchema,
  updateAddressSchema,
} from "./addresses/address.validator.js";
import {
  listCompanyMembers,
  removeCompanyMember,
  updateCompanyMember,
} from "./company/company.members.controller.js";
import { updateCompanyProfile } from "./company/company.profile.controller.js";
import allowedTo from "../../middlewares/allowed.to.js";
import upload from "../../middlewares/upload.middleware.js";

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
router.patch("/profile", verifyAccessToken, validateSchema(updateProfileSchema), updateProfileController);
router.get("/profile/interests", verifyAccessToken, getProfileInterestsController);
router.patch("/profile/interests", verifyAccessToken, validateSchema(updateInterestsSchema), updateProfileInterestsController);
router.post("/profile/interests/requests", verifyAccessToken, validateSchema(requestInterestSchema), requestProfileInterestController);
router.post(
  "/profile/avatar",
  verifyAccessToken,
  upload.fields([{ name: "avatar", maxCount: 1 }]),
  uploadAvatarController
);

// Saved user addresses
router.get("/addresses", verifyAccessToken, listAddresses);
router.post("/addresses", verifyAccessToken, validateSchema(createAddressSchema), createAddress);
router.patch("/addresses/:addressId", verifyAccessToken, validateSchema(updateAddressSchema), updateAddress);
router.patch("/addresses/:addressId/default", verifyAccessToken, setDefaultAddress);
router.delete("/addresses/:addressId", verifyAccessToken, deleteAddress);

// Company team (same-company members) & Company profile (OWNER only)
router.get(
  "/company/members",
  verifyAccessToken,
  listCompanyMembers
);
router.patch(
  "/company/members/:memberId",
  verifyAccessToken,
  allowedTo("OWNER", "ADMIN"),
  updateCompanyMember
);
router.delete(
  "/company/members/:memberId",
  verifyAccessToken,
  allowedTo("OWNER", "ADMIN"),
  removeCompanyMember
);
router.patch(
  "/company/profile",
  verifyAccessToken,
  allowedTo("OWNER"),
  updateCompanyProfile
);

// Password reset
router.post("/forget-password", forgotPasswordController);
router.post("/reset-password", resetPasswordController);

// Company Verification
router.use("/company-verification", companyVerificationRoutes);

export default router;
