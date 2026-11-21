import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generateError.js";
import validateListingMedia from "../../../utils/validateListingMedia.js";
import { checkExists } from "../../../utils/checkModelExistence.js";

const createListingService = async ({
    data,
    userId,
    companyId,
    media = { images: [], videos: [] }
}) => {
    // Check if company is verified
    const company = await checkExists(prisma.company, {id: companyId});
    if (!company) {
        throw generateError("Company not found", 404);
    }

    if (company.verificationStatus !== "VERIFIED") {
        throw generateError(
            "Your company must be verified to create a listing",
            403
        );
    }

    // Check if category exists and is active
    const category = await checkExists(prisma.materialCategory, {id: data.categoryId});

    if (!category) {
        throw generateError("Material category not found", 404);
    }

    if (!category.isActive) {
        throw generateError("This material category is inactive", 400);
    }

    if (category.eligibility === "PROHIBITED") {
        throw generateError("This material is prohibited from being listed",400 );
    }

    // Prepare media data
    const mediaRecords = [
        ...media.images.map((image, index) => ({
            url: image.url,
            type: "IMAGE",
            displayOrder: index,
        })),

        ...media.videos.map((video, index) => ({
            url: video.url,
            type: "VIDEO",
            displayOrder: media.images.length + index,
        }))
    ];

    // Create listing
    const listing = await prisma.listing.create({
        data: {
            title: data.title,
            description: data.description,
            type: data.type,
            status: "PENDING_AI_REVIEW",
            price: data.price,
            totalQuantity: data.totalQuantity,
            availableQuantity: data.totalQuantity,
            minimumOrderQuantity: data.minimumOrderQuantity,
            unit: data.unit,
            condition: data.condition,
            storageRequirements: data.storageRequirements,
            defects: data.defects,
            specifications: data.specifications,
            governorate: data.governorate,
            city: data.city,
            fullAddress: data.fullAddress,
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

    return listing;
};

export { createListingService };
