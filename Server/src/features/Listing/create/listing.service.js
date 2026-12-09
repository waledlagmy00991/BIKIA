import generateError from "../../../utils/generate.error.js";
import { checkExists } from "../../../utils/check.model.existence.js";
import prisma from "../../../config/db.js";
import { notifySiteAdmins } from "../../admin/admin.audit.service.js";
import { notifyInterestedUsers } from "../../notifications/listing.interest.notification.service.js";
const createListingService = async ({
    data,
    userId,
    companyId,
    media = { images: [], videos: [] },
    aiReview = null,
    tx
}) => {
    if (!tx) {
        return prisma.$transaction((transaction) =>
            createListingService({
                data,
                userId,
                companyId,
                media,
                aiReview,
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

    const finalStatus = aiReview?.listingStatus || "PENDING_AI_REVIEW";
    const originalTitle = data.title;
    const originalDescription = data.description;
    const finalTitle = finalStatus === "PUBLISHED" && aiReview?.proposal?.title ? aiReview.proposal.title : data.title;
    const finalDescription =
        finalStatus === "PUBLISHED" && aiReview?.proposal?.description ? aiReview.proposal.description : data.description;

    // Create listing
    const listing = await db.listing.create({
        data: {
            ...data,
            title: finalTitle,
            description: finalDescription,
            status: finalStatus,
            publishedAt: finalStatus === "PUBLISHED" ? new Date() : null,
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
            media: true,
            category: { select: { id: true, name: true } },
        }
    });

    if (aiReview) {
        await db.listingReview.create({
            data: {
                listingId: listing.id,
                type: "AI",
                status: aiReview.reviewStatus || "FLAGGED",
                reason: aiReview.reason || null,
                findings: aiReview.findings || null,
            },
        });
    }

    if (finalStatus === "PUBLISHED") {
        await notifyInterestedUsers(db, listing);
    } else if (finalStatus === "PENDING_MANUAL_REVIEW" || finalStatus === "PENDING_AI_REVIEW") {
        await notifySiteAdmins(db, {
            eventKey: `listing-submitted:${listing.id}`,
            type: "LISTING_SUBMITTED",
            message: `Listing "${listing.title}" requires manual review.`,
            resourceType: "Listing",
            resourceId: listing.id,
        });
    }

    return {
        ...listing,
        aiReview: aiReview
            ? {
                  status: finalStatus,
                  reviewStatus: aiReview.reviewStatus,
                  reason: aiReview.reason,
                  proposalGenerated: Boolean(aiReview.proposal),
                  originalTitle,
                  originalDescription,
              }
            : null,
    };
};

export { createListingService };
