import { createListingService } from "./listingService.js";
import asyncWrapper from "../../../middlewares/asyncWrapper.js";
import uploadToCloudinary from "../../../utils/uploadToCloudinary.js";
import validateListingMedia from "../../../utils/validateListingMedia.js"
import deleteFromCloudinary from "../../../utils/deleteFromCloudinary.js";
import generateError from "../../../utils/generateError.js";

const createListingController = asyncWrapper(async (req, res) => {
    const listingData = req.body;

    // User data from JWT payload
    const userId = req.userData.userId;
    const companyId = req.userData.companyId;

    // Uploaded files from Multer
    const images = req.files?.images || [];
    const videos = req.files?.videos || [];

  
    await validateListingMedia({ images, videos });
    const uploadedFiles = [];

    try {
        // Upload images
        const imageResults = await Promise.allSettled(
            images.map((image) => uploadToCloudinary(image))
        );

        const uploadedImages = imageResults
            .filter((result) => result.status === "fulfilled")
            .map((result) => result.value);

        uploadedFiles.push(...uploadedImages);

        //reject images
        const failedImages = imageResults.filter(
            (result) => result.status === "rejected"
        );

        if (failedImages.length > 0) {
            throw generateError("Failed to upload one or more images", 500);
        }

        // Upload videos
        const videoResults = await Promise.allSettled(
            videos.map((video) => uploadToCloudinary(video))
        );

        const uploadedVideos = videoResults
            .filter((result) => result.status === "fulfilled")
            .map((result) => result.value);

        uploadedFiles.push(...uploadedVideos);

        // At least one video must be uploaded successfully
        if (uploadedVideos.length === 0) {
            throw generateError(
                "At least one video must be uploaded successfully",
                500
            );
        }

        const failedVideos = videoResults.filter((result) => result.status === "rejected");

        // Create listing
        const listing = await createListingService({
            data: listingData,
            userId,
            companyId,
            media: {
                images: uploadedImages,
                videos: uploadedVideos,
            },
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
export default createListingController;