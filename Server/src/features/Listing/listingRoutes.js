import { Router } from "express";

import upload from "../../middlewares/uploadMiddleware.js";
import  { createListingController }  from "./create/listingController.js";
import { createListingSchema } from "./create/listingValidator.js";

import  updateListingController  from "./update/updateListingController.js";
import { updateListingSchema } from "./update/updateListingValidator.js";

import validateSchema from "../../middlewares/validateSchema.js";
import { verifyAccessToken } from "../../middlewares/verifyTokens.js";
import validateListingFiles from "../../middlewares/validateListingFiles.js";
import allowedTo from "../../middlewares/allowedTo.js";
import { deleteListingController } from "./delete/deleteListingController.js";
const router = Router();

// Create Listing
router.post(
    "/",
    verifyAccessToken ,
    allowedTo("SELLER", "ADMIN", "OWNER"),

    upload.fields([
        { name: "images", maxCount: 10 },
        { name: "videos", maxCount: 2 },
    ]),

    validateSchema(createListingSchema),
    validateListingFiles,
    createListingController
);

// Update Listing
router.patch(
    "/:listingId",
    verifyAccessToken,
    allowedTo("SELLER", "ADMIN", "OWNER"),

    upload.fields([
        { name: "images", maxCount: 10 },
        { name: "videos", maxCount: 2 },
    ]),

    validateSchema(updateListingSchema),
    updateListingController
);
//Delete
router.delete(
    "/:listingId",
    verifyAccessToken,
    allowedTo("SELLER", "ADMIN", "OWNER"),
    deleteListingController
);

export default router;