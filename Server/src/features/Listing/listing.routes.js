
import { Router } from "express";

import upload from "../../middlewares/upload.middleware.js";
import {
    createListingController,
} from "./create/listing.controller.js";
import {
    createListingSchema,
} from "./create/listing.validator.js";
import updateListingController from "./update/update.listing.controller.js";
import {
    updateListingSchema,
} from "./update/update.listing.validator.js";

import validateSchema from "../../middlewares/validate.schema.js";
import { verifyAccessToken } from "../../middlewares/verify.tokens.js";
import validateListingFiles from "../../middlewares/validate.listing.files.js";
import allowedTo from "../../middlewares/allowed.to.js";

import { deleteListingController } from "./delete/delete.listing.controller.js";
import generateError from "../../utils/generate.error.js";
import { getPublicCategoriesController } from "../admin/category/material.category.controller.js";

const router = Router();

const requireFixedPriceListing = (req, res, next) => {
    if (req.body.salesMethod !== "FIXED_PRICE") {
        return next(generateError("Use the auction endpoint to create an auction listing", 400));
    }
    next();
};

router.get("/categories", getPublicCategoriesController);

router.use(verifyAccessToken);
router.use(allowedTo("OWNER", "ADMIN","SELLER"));

// CREATE LISTING
router.post(
    "/",
    upload.fields([
        { name: "images", maxCount: 10 },
        { name: "videos", maxCount: 2 },
    ]),
    validateSchema(createListingSchema),
    requireFixedPriceListing,
    validateListingFiles,
    createListingController
);

// UPDATE LISTING
// Permissions are checked inside the service:
// OWNER, ADMIN, or listing creator.
router.patch(
    "/:listingId",
    upload.fields([
        { name: "images", maxCount: 10 },
        { name: "videos", maxCount: 2 },
    ]),
    validateSchema(updateListingSchema),
    updateListingController
);

// DELETE LISTING
router.delete(
    "/:listingId",
    deleteListingController
);

export default router;
