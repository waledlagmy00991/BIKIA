
import updateListingService from "./update.listing.service.js";

import asyncWrapper from "../../../middlewares/async.wrapper.js";

import deleteFromCloudinary from "../../../utils/delete.from.cloudinary.js";
import uploadToCloudinary from "../../../utils/upload.to.cloudinary.js";
import generateError from "../../../utils/generate.error.js";
import validateListingMedia from "../../../utils/validate.listing.media.js";

const updateListingController = asyncWrapper(async (req, res) => {
    const { userId, companyId, roles } = req.userData;

    const listingId = req.params.listingId;

    const {
        mediaToDelete: mediaToDeleteRaw,
        ...data
    } = req.body;

    const images = req.files?.images || [];
    const videos = req.files?.videos || [];

    const uploadedFiles = [];

    try {
        // Parse mediaToDelete
        let mediaToDelete = [];

        if (mediaToDeleteRaw) {
            try {
                mediaToDelete = JSON.parse(mediaToDeleteRaw);
            } catch {
                throw generateError("Invalid mediaToDelete JSON", 400);
            }
        }

        // Validate mediaToDelete
        const isValidMediaToDelete =
            Array.isArray(mediaToDelete) &&
            mediaToDelete.every(
                (id) =>
                    typeof id === "string" &&
                    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
                        id
                    )
            );

        if (!isValidMediaToDelete) {
            throw generateError(
                "mediaToDelete must be an array of valid IDs",
                400
            );
        }

        // Validate uploaded files
        await validateListingMedia({
            images,
            videos,
            validateCounts: false,
        });

        // Upload images
        const imageResults = await Promise.allSettled(
            images.map((image) => uploadToCloudinary(image))
        );

        const uploadedImages = imageResults
            .filter((result) => result.status === "fulfilled")
            .map((result) => result.value);

        uploadedFiles.push(...uploadedImages);

        if (imageResults.some((result) => result.status === "rejected")) {
            throw generateError(
                "Failed to upload one or more images",
                500
            );
        }

        // Upload videos
        const videoResults = await Promise.allSettled(
            videos.map((video) => uploadToCloudinary(video))
        );

        const uploadedVideos = videoResults
            .filter((result) => result.status === "fulfilled")
            .map((result) => result.value);

        uploadedFiles.push(...uploadedVideos);

        if (videos.length > 0 && uploadedVideos.length === 0) {
            throw generateError("Failed to upload videos", 500);
        }

        // Update listing
        const updatedListing = await updateListingService(
            listingId,
            data,
            companyId,
            userId,
            roles,
            {
                images: uploadedImages,
                videos: uploadedVideos,
                mediaToDelete,
            }
        );

        // Detect failed video uploads
        const failedVideos = videoResults.filter(
            (result) => result.status === "rejected"
        );

        return res.status(200).json({
            success: true,
            message: "Listing updated successfully",
            data: updatedListing,

            warnings:
                failedVideos.length > 0
                    ? {
                        message: "Some videos failed to upload",
                        failedVideosCount: failedVideos.length,
                    }
                    : undefined,
        });
    } catch (error) {
        // Rollback newly uploaded Cloudinary files if update fails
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
});

export default updateListingController;
