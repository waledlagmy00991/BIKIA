import asyncWrapper from "../../../middlewares/async.wrapper.js";
import deleteListingService from "./delete.listing.service.js";

const deleteListingController = asyncWrapper(async (req, res) => {
    const { listingId } = req.params;
    const { userId, companyId, roles } = req.userData;

    const result = await deleteListingService(
        listingId,
        userId,
        companyId,
        roles
    );

    return res.status(200).json({
        success: true,
        ...result,
    });
});

export { deleteListingController };