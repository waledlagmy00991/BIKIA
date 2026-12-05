
import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";
import uploadToCloudinary from "../../../utils/upload.to.cloudinary.js";
import deleteFromCloudinary from "../../../utils/delete.from.cloudinary.js";
import { notifySiteAdmins } from "../../admin/admin.audit.service.js";

const DOCUMENTS_FOLDER = "Bikia/company-documents";
const SUBMITTABLE_STATUSES = ["NOT_SUBMITTED", "REJECTED"];

const uploadCompanyDocumentsService = async ({
    companyId,
    files,
}) => {
    // 1. Check company existence
    const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { id: true, isPlatformAccount: true, verificationStatus: true },
    });

    if (!company) {
        throw generateError("Company not found", 404);
    }
    if (company.isPlatformAccount) {
        throw generateError("The platform company cannot submit verification documents", 403);
    }
    if (!SUBMITTABLE_STATUSES.includes(company.verificationStatus)) {
        throw generateError(
            company.verificationStatus === "VERIFIED"
                ? "Your company is already verified"
                : "Your verification request is already under review",
            409
        );
    }

    const commercialFile = files.commercialRegistration;
    const taxFile = files.taxRegistration;

    // 2. Get existing documents
    const existingDocuments = await prisma.companyDocument.findMany({
        where: { companyId },
    });

    const oldCommercialDocument = existingDocuments.find(
        (doc) => doc.documentType === "COMMERCIAL_REGISTRATION"
    );

    const oldTaxDocument = existingDocuments.find(
        (doc) => doc.documentType === "TAX_REGISTRATION"
    );

    const uploadedFiles = [];

    try {
        // 3. Upload files to Cloudinary
        const commercialUpload = await uploadToCloudinary(
            commercialFile,
            DOCUMENTS_FOLDER
        );

        uploadedFiles.push(commercialUpload);

        const taxUpload = await uploadToCloudinary(
            taxFile,
            DOCUMENTS_FOLDER
        );

        uploadedFiles.push(taxUpload);

        // 4. Save documents in database
        const submittedAt = new Date();
        await prisma.$transaction(async (tx) => {
            await tx.companyDocument.upsert({
                where: {
                    companyId_documentType: {
                        companyId,
                        documentType: "COMMERCIAL_REGISTRATION",
                    },
                },
                create: {
                    companyId,
                    documentType: "COMMERCIAL_REGISTRATION",
                    url: commercialUpload.url,
                    publicId: commercialUpload.public_id,
                    resourceType: commercialUpload.resource_type,
                    status: "PENDING",
                },
                update: {
                    url: commercialUpload.url,
                    publicId: commercialUpload.public_id,
                    resourceType: commercialUpload.resource_type,
                    status: "PENDING",
                    createdAt: submittedAt,
                    reviewedAt: null,
                    reviewedById: null,
                    reviewedByAdminId: null,
                    reviewNotes: null,
                },
            });

            await tx.companyDocument.upsert({
                where: {
                    companyId_documentType: {
                        companyId,
                        documentType: "TAX_REGISTRATION",
                    },
                },
                create: {
                    companyId,
                    documentType: "TAX_REGISTRATION",
                    url: taxUpload.url,
                    publicId: taxUpload.public_id,
                    resourceType: taxUpload.resource_type,
                    status: "PENDING",
                },
                update: {
                    url: taxUpload.url,
                    publicId: taxUpload.public_id,
                    resourceType: taxUpload.resource_type,
                    status: "PENDING",
                    createdAt: submittedAt,
                    reviewedAt: null,
                    reviewedById: null,
                    reviewedByAdminId: null,
                    reviewNotes: null,
                },
            });

            // 5. Update company verification status
            const moved = await tx.company.updateMany({
                where: {
                    id: companyId,
                    verificationStatus: { in: SUBMITTABLE_STATUSES },
                },
                data: {
                    verificationStatus: "PENDING",
                },
            });
            if (moved.count !== 1) {
                throw generateError("Your verification request cannot be submitted right now", 409);
            }

            await notifySiteAdmins(tx, {
                eventKey: `company-verification-submitted:${companyId}:${submittedAt.getTime()}`,
                type: "COMPANY_VERIFICATION_SUBMITTED",
                message: "A company submitted verification documents for review.",
                resourceType: "Company",
                resourceId: companyId,
            });
        });

    } catch (error) {
        // Delete newly uploaded files if database operation fails
        await Promise.allSettled(
            uploadedFiles.map((file) =>
                deleteFromCloudinary(
                    file.public_id,
                    file.resource_type
                )
            )
        );

        throw error;
    }

    // 6. Delete old files only after successful database update
    const oldDocuments = [
        oldCommercialDocument,
        oldTaxDocument,
    ].filter(Boolean);

    await Promise.allSettled(
        oldDocuments.map((doc) =>
            deleteFromCloudinary(
                doc.publicId,
                doc.resourceType
            )
        )
    );

    return {
        message: "Company documents uploaded successfully",
        verificationStatus: "PENDING",
    };
};

const getCompanyVerificationService = async (companyId) => {
    const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: {
            id: true,
            verificationStatus: true,
            documents: {
                select: {
                    id: true,
                    documentType: true,
                    url: true,
                    status: true,
                    reviewNotes: true,
                    reviewedAt: true,
                    createdAt: true,
                },
                orderBy: {
                    createdAt: "desc",
                },
            },
        },
    });

    if (!company) {
        throw generateError("Company not found", 404);
    }

    return company;
};

export {
    uploadCompanyDocumentsService,
    getCompanyVerificationService,
};
