import prisma from "../../config/db.js";
import asyncWrapper from "../../middlewares/async.wrapper.js";
import generateError from "../../utils/generate.error.js";
import deleteFromCloudinary from "../../utils/delete.from.cloudinary.js";
import handleListingMedia from "../../utils/listing.media.handler.js";
import validateListingMedia from "../../utils/validate.listing.media.js";
import { createListingService } from "../Listing/create/listing.service.js";
import { createAuctionService } from "./auction.service.js";

const createAuctionController = asyncWrapper(async (req, res) => {
    const { userId, companyId, roles } = req.userData;
    const listingData = req.validatedListingData;
    const auctionData = req.validatedAuctionData;
    const images = req.files?.images || [];
    const videos = req.files?.videos || [];
    const uploadedFiles = [];

    console.log('req.validatedListingData', listingData);
    console.log('req.validatedAuctionData', auctionData);
    console.log('req.files', { images, videos });


    if (images.length < 1 || images.length > 10) {
        throw generateError("An auction must have between 1 and 10 images", 400);
    }

    await validateListingMedia({ images, videos, validateCounts: false });

    try {
        const { uploadedImages, uploadedVideos, failedVideos } =
            await handleListingMedia(images, videos);
        uploadedFiles.push(...uploadedImages, ...uploadedVideos);

        const auction = await prisma.$transaction(async (tx) => {
            const listing = await createListingService({
                data: listingData,
                userId,
                companyId,
                media: { images: uploadedImages, videos: uploadedVideos },
                tx,
            });

            return createAuctionService({
                auctionData,
                listingId: listing.id,
                userId,
                companyId,
                roles,
                tx,
            });
        });

        return res.status(201).json({
            success: true,
            message: "Auction created successfully",
            data: {
                ...auction,
                listingStatus: auction.listing.status,
            },
            ...(failedVideos.length > 0 && {
                warnings: {
                    message: "Some videos failed to upload",
                    failedVideosCount: failedVideos.length,
                },
            }),
        });
    } catch (error) {
        await Promise.allSettled(
            uploadedFiles.map((file) =>
                deleteFromCloudinary(file.public_id, file.resource_type)
            )
        );
        throw error;
    }
});

export { createAuctionController };
