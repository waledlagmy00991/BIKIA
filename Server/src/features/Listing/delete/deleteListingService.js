
import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generateError.js";
import { checkExists } from "../../../utils/checkModelExistence.js";
import deleteFromCloudinary from "../../../utils/deleteFromCloudinary.js";

const deleteListingService = async (listingId, userId, roles) => {
    let listingMedia = [];

    await prisma.$transaction(async (tx) => {
        //check if listing exists
        const listing = await checkExists(tx.listing, { id: listingId});
        if (!listing) {throw generateError("Listing not found", 404);}

        //check permissions
        const isAdminOrOwner = roles.some((role) =>["ADMIN", "OWNER"].includes(role));
        const isListingManager = listing.managerId === userId;
        if (!isAdminOrOwner && !isListingManager) {throw generateError("You are not allowed to delete this listing",403);}

        // check for approved or paid purchase requests
        const blockingRequest = await tx.purchaseRequest.findFirst({
            where: {
                listingId,
                status: {
                    in: ["APPROVED", "PAID"],
                },
            },
            select: {
                id: true,
                status: true,
            },
        });

        if (blockingRequest) {throw generateError("Cannot delete listing because it has approved or paid purchase requests",409)}

        //media before deleting the listing
        listingMedia = await tx.listingMedia.findMany({
            where: { listingId },
            select: {
                publicId: true,
                resourceType: true,
            },
        });

        //delete all remaining purchase requests
        await tx.purchaseRequest.deleteMany({
            where: { listingId },
        });

        //delete the listing
        await tx.listing.delete({
            where: { id: listingId },
        });
    });

    //delete media from Cloudinary after successful transaction
    const deletionResults = await Promise.allSettled(
        listingMedia.filter((media) => media.publicId && media.resourceType).map((media) =>
                deleteFromCloudinary(media.publicId, media.resourceType)
            )
    );

    //check for failed Cloudinary deletions
    const failedDeletions = deletionResults.filter((result) => result.status === "rejected");


    return {
        message: "Listing deleted successfully",
    };
};

export default deleteListingService;
