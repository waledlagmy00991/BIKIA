import asyncWrapper from "../../middlewares/async.wrapper.js";
import { listInterestRequests, reviewInterestRequest } from "./interest.service.js";

const listInterestRequestsController = asyncWrapper(async (req, res) => {
    const { status, page, limit } = req.query;
    const data = await listInterestRequests({ status, page, limit });

    return res.status(200).json({
        success: true,
        message: "Interest requests fetched successfully",
        data,
    });
});

const reviewInterestRequestController = asyncWrapper(async (req, res) => {
    const { id } = req.params;
    const { action, reviewNote } = req.body ?? {};
    const reviewerId = req.userData?.userId ?? req.user?.id;

    if (!["approve", "reject"].includes(String(action))) {
        return res.status(400).json({
            success: false,
            message: "action must be 'approve' or 'reject'",
        });
    }

    const request = await reviewInterestRequest({
        requestId: id,
        action,
        reviewNote,
        reviewerId,
    });

    return res.status(200).json({
        success: true,
        message: `Interest request ${action === "approve" ? "approved" : "rejected"}`,
        data: { request },
    });
});

export { listInterestRequestsController, reviewInterestRequestController };
