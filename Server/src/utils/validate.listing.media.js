
import generateError from "./generate.error.js";
import { validateVideoDuration } from "../features/Listing/listing.media.service.js";

const validateListingMedia = async ({images = [], videos = [],validateCounts = true}) => {

    // validate file counts (used during creation)
    if (validateCounts) {
        if (images.length < 3 || images.length > 10) {
            throw generateError("A listing must have between 3 and 10 images", 400);
        }

        if (videos.length < 1 || videos.length > 2) {
            throw generateError("A listing must have between 1 and 2 videos", 400);
        }
    }

    // Validate image sizes (10 MB maximum)
    const invalidImages = images.filter(
        image => image.size > 10 * 1024 * 1024
    );

    if (invalidImages.length > 0) {
        throw generateError("Each image must not exceed 10 MB", 400);
    }

    // Validate video sizes (100 MB maximum)
    const invalidVideos = videos.filter(
        video => video.size > 100 * 1024 * 1024
    );

    if (invalidVideos.length > 0) {
        throw generateError("Each video must not exceed 100 MB", 400);
    }

    // Validate video durations
    if (videos.length > 0) {
        await validateVideoDuration(videos);
    }
};

export default validateListingMedia;
