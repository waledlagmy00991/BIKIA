import asyncWrapper from "../../../middlewares/async.wrapper.js";
import { unarchiveListingService } from "./unarchive.listing.service.js";

const unarchiveListingController = asyncWrapper(async (req, res) => {
    const { userId, companyId, roles } = req.userData;

    const result = await unarchiveListingService(
        req.params.listingId,
        userId,
        companyId,
        roles
    );

    return res.status(200).json({
        success: true,
        message: "Listing restored successfully",
        data: result,
    });
});

export { unarchiveListingController };
