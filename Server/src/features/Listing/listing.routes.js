
import { Router } from "express";
import multer from "multer";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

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
import {
    createDraftListingController,
    saveDraftListingController,
} from "./draft/draft.listing.controller.js";
import {
    createDraftListingSchema,
    saveDraftListingSchema,
} from "./draft/draft.listing.validator.js";
import { unarchiveListingController } from "./archive/unarchive.listing.controller.js";
import generateError from "../../utils/generate.error.js";
import asyncWrapper from "../../middlewares/async.wrapper.js";
import { getAllCategoriesService } from "../admin/category/material.category.service.js";
import {
    getArchivedCompanyListingsService,
    getCompanyListingByIdService,
    getCompanyListingsService,
    getListingByIdService,
    getMarketplaceFiltersService,
    getMarketplaceListingsService,
} from "./read/listing.read.service.js";

const router = Router();

const SEARCH_IMAGE_DIR = path.resolve(process.cwd(), "uploads", "search-images");
const SEARCH_IMAGE_EXT = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
};
const SEARCH_IMAGE_MIME = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
};

const searchImageUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 8 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        cb(null, Boolean(SEARCH_IMAGE_EXT[file.mimetype]));
    },
});

// Public image-search upload: stores the photo so the AI search service can
// consume it later. Returns an id that travels with the listings query as
// ?image=<id>.
router.post(
    "/search-image",
    searchImageUpload.single("image"),
    asyncWrapper(async (req, res) => {
        if (!req.file?.buffer) {
            throw generateError("Image file is required", 400);
        }
        const id = `${randomUUID()}${SEARCH_IMAGE_EXT[req.file.mimetype]}`;
        await mkdir(SEARCH_IMAGE_DIR, { recursive: true });
        await writeFile(path.join(SEARCH_IMAGE_DIR, id), req.file.buffer);
        return res.status(201).json({
            success: true,
            message: "Search image uploaded successfully",
            data: { id },
        });
    })
);

router.get(
    "/search-image/:id",
    asyncWrapper(async (req, res) => {
        const id = path.basename(String(req.params.id ?? ""));
        const filePath = path.join(SEARCH_IMAGE_DIR, id);
        if (!id || !existsSync(filePath)) {
            throw generateError("Search image not found", 404);
        }
        const mime = SEARCH_IMAGE_MIME[path.extname(id).toLowerCase()] ?? "application/octet-stream";
        res.type(mime);
        return res.sendFile(filePath);
    })
);

const requireFixedPriceListing = (req, res, next) => {
    if (req.body.salesMethod !== "FIXED_PRICE") {
        return next(generateError("Use the auction endpoint to create an auction listing", 400));
    }
    next();
};

// Public read-only list of active allowed categories for marketplace filters & listing creation
router.get(
    "/categories",
    asyncWrapper(async (req, res) => {
        const categories = await getAllCategoriesService({
            eligibility: "ALLOWED",
            isActive: "true",
        });

        return res.status(200).json({
            success: true,
            message: "Categories fetched successfully",
            data: categories,
        });
    })
);

router.get(
    "/filters",
    asyncWrapper(async (req, res) => {
        const filters = await getMarketplaceFiltersService();
        return res.status(200).json({
            success: true,
            message: "Listing filters fetched successfully",
            data: filters,
        });
    })
);

router.get(
    "/mine",
    verifyAccessToken,
    asyncWrapper(async (req, res) => {
        const listings = await getCompanyListingsService(req.userData.companyId);
        const visibleListings = req.query.scope === "personal"
            ? listings.filter((listing) => String(listing.createdById ?? "") === String(req.userData.userId))
            : listings;
        return res.status(200).json({
            success: true,
            message: "Company listings fetched successfully",
            data: visibleListings,
        });
    })
);

router.get(
    "/mine/:listingId",
    verifyAccessToken,
    allowedTo("OWNER", "ADMIN", "SELLER"),
    asyncWrapper(async (req, res) => {
        const listing = await getCompanyListingByIdService(
            req.params.listingId,
            req.userData.companyId,
            req.userData.userId,
            req.userData.roles
        );
        return res.status(200).json({
            success: true,
            message: "Company listing fetched successfully",
            data: listing,
        });
    })
);

router.get(
    "/archived",
    verifyAccessToken,
    allowedTo("OWNER", "ADMIN", "SELLER"),
    asyncWrapper(async (req, res) => {
        const listings = await getArchivedCompanyListingsService(req.userData.companyId);
        return res.status(200).json({
            success: true,
            message: "Archived listings fetched successfully",
            data: listings,
        });
    })
);

router.get(
    "/",
    asyncWrapper(async (req, res) => {
        const listings = await getMarketplaceListingsService(req.query);
        return res.status(200).json({
            success: true,
            message: "Listings fetched successfully",
            data: listings,
        });
    })
);

router.get(
    "/:listingId",
    asyncWrapper(async (req, res) => {
        const listing = await getListingByIdService(req.params.listingId);
        return res.status(200).json({
            success: true,
            message: "Listing fetched successfully",
            data: listing,
        });
    })
);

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

// CREATE DRAFT LISTING
router.post(
    "/draft",
    upload.fields([
        { name: "images", maxCount: 10 },
        { name: "videos", maxCount: 2 },
    ]),
    validateSchema(createDraftListingSchema),
    createDraftListingController
);

// SAVE DRAFT LISTING
router.patch(
    "/:listingId/draft",
    validateSchema(saveDraftListingSchema),
    saveDraftListingController
);

// UNARCHIVE LISTING
router.post(
    "/:listingId/unarchive",
    unarchiveListingController
);

// DELETE LISTING
router.delete(
    "/:listingId",
    deleteListingController
);

export default router;
