import generateError from "../../../utils/generate.error.js";
import { checkExists } from "../../../utils/check.model.existence.js";
import prisma from "../../../config/db.js";
import { notifySiteAdmins } from "../../admin/admin.audit.service.js";
const createListingService = async ({
    data,
    userId,
    companyId,
    media = { images: [], videos: [] },
    tx
}) => {
    if (!tx) {
        return prisma.$transaction((transaction) =>
            createListingService({
                data,
                userId,
                companyId,
                media,
                tx: transaction,
            })
        );
    }
 console.log("createListingService called with data:");
    const db = tx;
    // Check if company is verified
    const company = await checkExists(db.company, { id: companyId });
    if (!company) {
        throw generateError("Company not found", 404);
    }

    if (company.isPlatformAccount) {
        throw generateError("The platform company cannot create marketplace listings", 403);
    }

    if (company.verificationStatus !== "VERIFIED") {
        throw generateError(
            "Your company must be verified to create a listing",
            403
        );
    }

    // Check if category exists and is active
    const category = await checkExists(db.materialCategory, { id: data.categoryId });

    if (!category) {
        throw generateError("Material category not found", 404);
    }

    if (!category.isActive) {
        throw generateError("This material category is inactive", 400);
    }

    if (category.eligibility === "PROHIBITED") {
        throw generateError("This material is prohibited from being listed", 400);
    }

    // Strip retired specification keys
    if (data.specifications && typeof data.specifications === "object" && !Array.isArray(data.specifications)) {
        const { negotiable, ...restSpecs } = data.specifications;
        data.specifications = restSpecs;
    }

    // Prepare media data
    const mediaRecords = [
        ...media.images.map((image, index) => ({
            url: image.url,
            type: "IMAGE",
            displayOrder: index,
            publicId: image.public_id,
            resourceType: image.resource_type,
        })),

        ...media.videos.map((video, index) => ({
            url: video.url,
            type: "VIDEO",
            displayOrder: media.images.length + index,
            publicId: video.public_id,
            resourceType: video.resource_type,
        }))
    ];

    // Create listing
    const listing = await db.listing.create({
        data: {
            ...data,
            status: "PENDING_AI_REVIEW",
            availableQuantity: data.totalQuantity,
            shippingResponsibility: data.shippingResponsibility,

            companyId: company.id,
            createdById: userId,
            managerId: userId,
            categoryId: category.id,


            // Create related media
            media: {
                create: mediaRecords,
            },
        },
        include: {
            media: true
        }
    });

    await notifySiteAdmins(db, {
        eventKey: `listing-submitted:${listing.id}`,
        type: "LISTING_SUBMITTED",
        message: "A listing was submitted for review.",
        resourceType: "Listing",
        resourceId: listing.id,
    });

    return listing;
};

export { createListingService };
