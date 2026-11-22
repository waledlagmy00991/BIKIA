const validateListingFiles = (req, res, next) => {
    const images = req.files?.images || [];
    const videos = req.files?.videos || [];

    // Validate images count (3-10)
    if (images.length < 3 || images.length > 10) {
        return res.status(400).json({
            success: false,
            message: "You must upload between 3 and 10 images",
        });
    }

    // Validate videos count (1-2)
    if (videos.length < 1 || videos.length > 2) {
        return res.status(400).json({
            success: false,
            message: "You must upload between 1 and 2 videos",
        });
    }

    // Validate image size (10 MB)
    const maxImageSize = 10 * 1024 * 1024;

    if (images.some((image) => image.size > maxImageSize)) {
        return res.status(400).json({
            success: false,
            message: "Each image must not exceed 10 MB",
        });
    }

    // Validate video size (100 MB)
    const maxVideoSize = 100 * 1024 * 1024;

    if (videos.some((video) => video.size > maxVideoSize)) {
        return res.status(400).json({
            success: false,
            message: "Each video must not exceed 100 MB",
        });
    }

    next();
};

export default validateListingFiles;