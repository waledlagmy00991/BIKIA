import express from "express";
import { verifyAccessToken } from "../../middlewares/verify.tokens.js";
import allowedTo from "../../middlewares/allowed.to.js";
import upload from "../../middlewares/upload.middleware.js";
import {
    getPreviewListingController,
    listMyPreviewsController,
    listPreviewRequestsController,
    requestPreviewController,
    uploadPreviewVideoController,
} from "./preview.controller.js";

const router = express.Router();

router.use(verifyAccessToken);

const staff = allowedTo("SITE_ADMIN", "SUPPORT_TEAM");

router.post("/requests", requestPreviewController);
router.get("/mine", listMyPreviewsController);

router.get("/admin/requests", staff, listPreviewRequestsController);
router.get("/admin/listings/:listingId", staff, getPreviewListingController);
router.post(
    "/admin/listings/:listingId/video",
    staff,
    upload.single("video"),
    uploadPreviewVideoController
);
router.post(
    "/admin/requests/:requestId/video",
    staff,
    upload.single("video"),
    uploadPreviewVideoController
);

export default router;
