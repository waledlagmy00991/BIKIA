import express from "express";
import { verifyAccessToken } from "../../middlewares/verify.tokens.js";
import publicProfileController from "./public.profile.controller.js";
import publicCompanyProfileController from "./company.profile.controller.js";

const router = express.Router();

router.get("/companies/:id", publicCompanyProfileController);
router.get("/:id/profile", verifyAccessToken, publicProfileController);

export default router;
