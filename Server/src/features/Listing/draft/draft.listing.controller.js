import asyncWrapper from "../../../middlewares/async.wrapper.js";
import uploadToCloudinary from "../../../utils/upload.to.cloudinary.js";
import deleteFromCloudinary from "../../../utils/delete.from.cloudinary.js";
import validateListingMedia from "../../../utils/validate.listing.media.js";
import generateError from "../../../utils/generate.error.js";
import { createDraftListingService, saveDraftListingService } from "./draft.listing.service.js";

const uploadFiles = async (files) => {
    const results = await Promise.allSettled(files.map((file) => uploadToCloudinary(file)));
    if (results.some((result) => result.status === "rejected")) {
        throw generateError("Failed to upload one or more files", 500);
    }
    return results.map((result) => result.value);
};

const createDraftListingController = asyncWrapper(async (req, res) => {
    const { userId, companyId } = req.userData;
    const images = req.files?.images || [];
    const videos = req.files?.videos || [];
    const uploadedFiles = [];

    try {
        await validateListingMedia({ images, videos, validateCounts: false });

        const uploadedImages = await uploadFiles(images);
        uploadedFiles.push(...uploadedImages);
        const uploadedVideos = await uploadFiles(videos);
        uploadedFiles.push(...uploadedVideos);

        const listing = await createDraftListingService({
            data: req.body,
            userId,
            companyId,
            media: { images: uploadedImages, videos: uploadedVideos },
        });

        return res.status(201).json({
            success: true,
            message: "Draft saved successfully",
            data: listing,
        });
    } catch (error) {
        await Promise.allSettled(
            uploadedFiles.map((file) => deleteFromCloudinary(file.public_id, file.resource_type))
        );
        throw error;
    }
});

const saveDraftListingController = asyncWrapper(async (req, res) => {
    const { userId, companyId, roles } = req.userData;

    const listing = await saveDraftListingService(
        req.params.listingId,
        req.body,
        companyId,
        userId,
        roles
    );

    return res.status(200).json({
        success: true,
        message: "Draft saved successfully",
        data: listing,
    });
});

export { createDraftListingController, saveDraftListingController };
