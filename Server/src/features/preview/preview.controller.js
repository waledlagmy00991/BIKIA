import asyncWrapper from "../../middlewares/async.wrapper.js";
import generateError from "../../utils/generate.error.js";
import {
    getPreviewListing,
    listMyPreviews,
    listPreviewRequests,
    requestPreview,
    uploadPreviewVideo,
} from "./preview.service.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const requireUuid = (value, field) => {
    if (typeof value !== "string" || !UUID_RE.test(value)) {
        throw generateError(`${field} must be a valid id`, 400);
    }
    return value;
};

const requestPreviewController = asyncWrapper(async (req, res) => {
    const { listingId, auctionId } = req.body ?? {};
    const result = await requestPreview({
        listingId: listingId ? requireUuid(listingId, "listingId") : null,
        auctionId: auctionId ? requireUuid(auctionId, "auctionId") : null,
        userId: req.userData.userId,
        companyId: req.userData.companyId,
    });
    res.status(201).json({ success: true, data: result });
});

const listMyPreviewsController = asyncWrapper(async (req, res) => {
    const items = await listMyPreviews({ userId: req.userData.userId });
    res.status(200).json({ success: true, data: items });
});

const listPreviewRequestsController = asyncWrapper(async (req, res) => {
    const groups = await listPreviewRequests();
    res.status(200).json({ success: true, data: groups });
});

const getPreviewListingController = asyncWrapper(async (req, res) => {
    const listingId = requireUuid(req.params.listingId, "listingId");
    const detail = await getPreviewListing({ listingId });
    res.status(200).json({ success: true, data: detail });
});

const uploadPreviewVideoController = asyncWrapper(async (req, res) => {
    const result = await uploadPreviewVideo({
        listingId: req.params.listingId ? requireUuid(req.params.listingId, "listingId") : null,
        requestId: req.params.requestId ? requireUuid(req.params.requestId, "requestId") : null,
        file: req.file,
        actorUserId: req.userData.userId,
    });
    res.status(201).json({ success: true, data: result });
});

export {
    getPreviewListingController,
    listMyPreviewsController,
    listPreviewRequestsController,
    requestPreviewController,
    uploadPreviewVideoController,
};
