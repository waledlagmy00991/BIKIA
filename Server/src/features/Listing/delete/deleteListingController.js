import asyncWrapper from "../../../middlewares/asyncWrapper.js";
import deleteListingService from "./deleteListingService.js";

const deleteListingController = asyncWrapper(async (req, res) => {

    const { listingId } = req.params;
    const { userId, roles } = req.userData;

  
    const result = await deleteListingService(
        listingId,
        userId,
        roles
    );

    return res.status(200).json({
        success: true,
        ...result,
    });
});

export { deleteListingController };