import asyncWrapper from "../../../middlewares/async.wrapper.js";
import generateError from "../../../utils/generate.error.js";

import {
    uploadCompanyDocumentsService,
    getCompanyVerificationService,
} from "./company.verification.service.js";
import { getCompanyVerificationDocument } from "./company.verification.document.service.js";

const checkCompanyOwner = (req) => {
    if (!req.userData) {
        throw generateError("Authentication required", 401);
    }

    if (!req.userData.companyId) {
        throw generateError("You are not associated with a company", 403);
    }


};

const uploadCompanyDocumentsController = asyncWrapper(
    async (req, res) => {
        checkCompanyOwner(req);
        const result = await uploadCompanyDocumentsService({
            companyId: req.userData.companyId,
            files: {
                commercialRegistration:
                    req.files.commercialRegistration[0],

                taxRegistration:
                    req.files.taxRegistration[0],
            },
        });

        res.status(201).json({
            success: true,
            ...result,
        });
    }
);

const getCompanyVerificationController = asyncWrapper(
    async (req, res) => {
        checkCompanyOwner(req);

        const result = await getCompanyVerificationService(
            req.userData.companyId
        );

        res.status(200).json({
            success: true,
            data: result,
        });
    }
);

const getVerificationDocumentController = asyncWrapper(
    async (req, res) => {
        checkCompanyOwner(req);
        const { buffer, contentType, contentDisposition } =
            await getCompanyVerificationDocument({
                companyId: req.userData.companyId,
                documentId: req.params.documentId,
                disposition: req.query.disposition,
            });
        res.setHeader("Content-Type", contentType);
        res.setHeader("Content-Disposition", contentDisposition);
        res.setHeader("Cache-Control", "private, no-store");
        res.send(buffer);
    }
);

export {
    uploadCompanyDocumentsController,
    getCompanyVerificationController,
    getVerificationDocumentController,
};
