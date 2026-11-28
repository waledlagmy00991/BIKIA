import asyncWrapper from "../../../middlewares/async.wrapper.js";
import generateError from "../../../utils/generate.error.js";

import {
    uploadCompanyDocumentsService,
    getCompanyVerificationService,
} from "./company.verification.service.js";

const checkCompanyOwner = (req) => {
    if (!req.user) {
        throw generateError("Authentication required", 401);
    }

    if (!req.user.companyId) {
        throw generateError("You are not associated with a company", 403);
    }

    if (!req.user.roles?.includes("OWNER")) {
        throw generateError("Only company owners can perform this action", 403);
    }
};

const uploadCompanyDocumentsController = asyncWrapper(
    async (req, res) => {
        checkCompanyOwner(req);

        const result = await uploadCompanyDocumentsService({
            companyId: req.user.companyId,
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
            req.user.companyId
        );

        res.status(200).json({
            success: true,
            data: result,
        });
    }
);

export {
    uploadCompanyDocumentsController,
    getCompanyVerificationController,
};
