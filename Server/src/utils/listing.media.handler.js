import uploadToCloudinary from "./upload.to.cloudinary.js";
import generateError from "./generate.error.js";


const handleListingMedia = async (images, videos) => {
    const uploadedFiles = [];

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
    return { uploadedImages, uploadedVideos, failedVideos: videoResults.filter((result) => result.status === "rejected") };
}

export default handleListingMedia;