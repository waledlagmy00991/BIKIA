
import { Router } from "express";

import uploadCompanyDocuments from "../../../middlewares/upload.company.documents.js";

import validateCompanyDocuments from "./company.verification.validator.js";
import { verifyAccessToken } from "../../../middlewares/verify.tokens.js";
import allowedTo from "../../../middlewares/allowed.to.js";

import {
    uploadCompanyDocumentsController,
    getCompanyVerificationController,
} from "./company.verification.controller.js";

const router = Router();
router.use(verifyAccessToken, allowedTo("OWNER","ADMIN"));

// Upload company verification documents
router.post(
    "/documents",
    uploadCompanyDocuments.fields([
        { name: "commercialRegistration", maxCount: 1 },
        { name: "taxRegistration", maxCount: 1 },
    ]),
    validateCompanyDocuments,
    uploadCompanyDocumentsController
);

// Get company verification status
router.get(
    "/me",
    getCompanyVerificationController
);

export default router;



