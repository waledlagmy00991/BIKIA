import { createListingService } from "./listing.service.js";
import { runListingAiReview } from "./listing.ai.review.service.js";
import prisma from "../../../config/db.js";
import asyncWrapper from "../../../middlewares/async.wrapper.js";
import uploadToCloudinary from "../../../utils/upload.to.cloudinary.js";
import validateListingMedia from "../../../utils/validate.listing.media.js"
import deleteFromCloudinary from "../../../utils/delete.from.cloudinary.js";
import generateError from "../../../utils/generate.error.js";
import handleListingMedia  from "../../../utils/listing.media.handler.js";
const createListingController = asyncWrapper(async (req, res) => {
    const listingData = req.body;

    // User data from JWT payload
    const { userId, companyId } = req.userData;

    // Uploaded files from Multer
    const images = req.files?.images || [];
    const videos = req.files?.videos || [];


    await validateListingMedia({ images, videos });
    const uploadedFiles = [];

    try {

        const { uploadedImages, uploadedVideos, failedVideos } = await handleListingMedia(images, videos);
        uploadedFiles.push(...uploadedImages, ...uploadedVideos);


        // Run AI image verification + professional proposal generation before DB transaction
        const categoryRow = await prisma.materialCategory.findUnique({
            where: { id: listingData.categoryId },
            select: { name: true },
        });
        const aiReview = await runListingAiReview({
            data: listingData,
            categoryName: categoryRow?.name ?? "Others",
            rawImages: images,
            rawVideos: videos,
        });

        // Create listing with AI review outcome & professional proposal
        const listing = await createListingService({
            data: listingData,
            userId,
            companyId,
            media: {
                images: uploadedImages,
                videos: uploadedVideos,
            },
            aiReview,
        });



        return res.status(201).json({
            success: true,
            message: "Listing created successfully",
            data: listing,
            warnings: failedVideos.length > 0
                ? {
                    message: "Some videos failed to upload",
                    failedVideosCount: failedVideos.length,
                }
                : undefined,
        });

    } catch (error) {
        // Delete successfully uploaded files if listing creation fails
        await Promise.allSettled(
            uploadedFiles.map((file) =>
                deleteFromCloudinary(file.public_id, file.resource_type)
            )
        );

        throw error;
    }
});

export { createListingController };
