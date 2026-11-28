
import prisma from "../../config/db.js";

import { createAuctionService } from "./auction.service.js";
import asyncWrapper from "../../middlewares/async.wrapper.js";
import { createListingService } from "../Listing/create/listing.service.js";
import validateListingMedia from "../../utils/validate.listing.media.js"
import deleteFromCloudinary from "../../utils/delete.from.cloudinary.js";
import handleListingMedia  from "../../utils/listing.media.handler.js";

const createAuctionController = asyncWrapper(async (req, res) => {
    const { userId, companyId, roles } = req.userData;
    const { listingData, auctionData } = req.body;


    // Uploaded files from Multer
    const images = req.files?.images || [];
    const videos = req.files?.videos || [];


    await validateListingMedia({ images, videos });
    const uploadedFiles = [];

    try {

        const { uploadedImages, uploadedVideos, failedVideos } = await handleListingMedia(images, videos);


        // Create listing


        const auction = await prisma.$transaction(async (tx) => {

            const listing = await createListingService(
                {
                    listingData, userId, companyId,
                    media: { images: uploadedImages, videos: uploadedVideos },
                    tx
                });

            const auction = await createAuctionService({
                auctionData: auctionData,
                listingId: listing.id,
                userId,
                companyId,
                roles,
                tx
            });
            return auction;
        })

        return res.status(201).json({
            success: true,
            message: "auction created successfully",
            data: auction,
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

export { createAuctionController };
