import express from "express";
import { verifyAccessToken } from "../../middlewares/verify.tokens.js";
import publicProfileController from "./public.profile.controller.js";
import publicCompanyProfileController from "./company.profile.controller.js";
import myProfileSummaryController from "./my.profile.summary.controller.js";
import teamContactController from "./team.contact.controller.js";

const router = express.Router();

router.post("/team/contact", teamContactController);
router.get("/me/profile-summary", verifyAccessToken, myProfileSummaryController);
router.get("/companies/:id", publicCompanyProfileController);
router.get("/:id/profile", verifyAccessToken, publicProfileController);

export default router;
