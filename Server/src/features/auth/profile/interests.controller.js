import asyncWrapper from "../../../middlewares/async.wrapper.js";
import {
    createInterestRequest,
    listUserInterests,
    replaceUserInterests,
} from "../../interests/interest.service.js";

const getProfileInterestsController = asyncWrapper(async (req, res) => {
    const userId = req.userData.userId;
    const data = await listUserInterests(userId);

    return res.status(200).json({
        success: true,
        message: "Interests fetched successfully",
        data,
    });
});

const updateProfileInterestsController = asyncWrapper(async (req, res) => {
    const userId = req.userData.userId;
    const { categoryIds, customInterest } = req.body ?? {};

    await replaceUserInterests(userId, {
        categoryIds: categoryIds ?? [],
        customInterest: customInterest ?? "",
    });

    const data = await listUserInterests(userId);

    return res.status(200).json({
        success: true,
        message: "Interests updated successfully",
        data,
    });
});

const requestProfileInterestController = asyncWrapper(async (req, res) => {
    const userId = req.userData.userId;
    const { name } = req.body ?? {};

    const request = await createInterestRequest(undefined, { userId, name });

    return res.status(201).json({
        success: true,
        message: "Interest request submitted for review",
        data: { request },
    });
});

export {
    getProfileInterestsController,
    requestProfileInterestController,
    updateProfileInterestsController,
};
