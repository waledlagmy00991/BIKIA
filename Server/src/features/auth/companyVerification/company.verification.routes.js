
import { Router } from "express";

import uploadCompanyDocuments from "../../../middlewares/upload.company.documents.js";

import validateCompanyDocuments from "./company.verification.validator.js";
import { verifyAccessToken } from "../../../middlewares/verify.tokens.js";
import allowedTo from "../../../middlewares/allowed.to.js";
import generateError from "../../../utils/generate.error.js";

import {
    uploadCompanyDocumentsController,
    getCompanyVerificationController,
    getVerificationDocumentController,
} from "./company.verification.controller.js";

const router = Router();

const documentFields = uploadCompanyDocuments.fields([
    { name: "commercialRegistration", maxCount: 1 },
    { name: "taxRegistration", maxCount: 1 },
]);

const receiveDocuments = (req, res, next) => {
    documentFields(req, res, (error) => {
        if (!error) return next();
        const message = error.code === "LIMIT_FILE_SIZE"
            ? "Each document must be 5MB or smaller"
            : error.message;
        next(generateError(message, 400));
    });
};
router.use(verifyAccessToken, allowedTo("OWNER","ADMIN"));

// Upload company verification documents
router.post(
    "/documents",
    receiveDocuments,
    validateCompanyDocuments,
    uploadCompanyDocumentsController
);

// Get company verification status
router.get(
    "/me",
    getCompanyVerificationController
);

// Stream a verification document (owner of the company only)
router.get(
    "/documents/:documentId",
    getVerificationDocumentController
);

export default router;



