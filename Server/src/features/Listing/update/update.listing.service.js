
import { prisma } from "../../../config/db.js";

import generateError from "../../../utils/generate.error.js";

import deleteFromCloudinary from "../../../utils/delete.from.cloudinary.js";
import { normalizeMoney, normalizeQuantity, toDecimal } from "../../auction/money.js";
import { notifySiteAdmins } from "../../admin/admin.audit.service.js";

const ACTIVE_REQUEST_STATUSES = [
    "PENDING",
    "APPROVED",
    "PAID",
    "PRICE_CHANGE_PENDING",
];

const COMMITTED_REQUEST_STATUSES = [
    "APPROVED",
    "PAID",
];
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const MATERIAL_DETAIL_FIELDS = [
    "condition",
    "defects",
    "specifications",
    "unit",
    "storageRequirements",
];

const ALLOWED_UPDATE_FIELDS = [
    "title",
    "description",
    "price",
    "totalQuantity",
    "minimumOrderQuantity",
    "unit",
    "condition",
    "storageRequirements",
    "defects",
    "specifications",
    "governorate",
    "city",
    "fullAddress",
    "shippingResponsibility",
];

// Compare two values
const areValuesEqual = (firstValue, secondValue) => {
    return JSON.stringify(firstValue) === JSON.stringify(secondValue);
};

// Extract role names from req.userData.roles
const getRoleNames = (roles) => {
    if (!roles) return [];

    const rolesArray = Array.isArray(roles)
        ? roles
        : [roles];

    return rolesArray
        .map((role) => {
            if (typeof role === "string") {
                return role;
            }

            if (typeof role === "object" && role !== null) {
                return role.name ?? role.role ?? null;
            }

            return null;
        })
        .filter(Boolean);
};

// Preserve listing details for committed DYNAMIC requests
const createListingSnapshot = (listing) => ({
    title: listing.title,
    description: listing.description,
    price: Number(listing.price),
    totalQuantity: Number(listing.totalQuantity),
    unit: listing.unit,
    condition: listing.condition,
    storageRequirements: listing.storageRequirements,
    defects: listing.defects,
    specifications: listing.specifications,
    governorate: listing.governorate,
    city: listing.city,
    shippingResponsibility: listing.shippingResponsibility,
});

const updateListingService = async (
    listingId,
    data,
    companyId,
    userId,
    roles,
    media = {}
) => {
    /////////////////////////// INCOMING MEDIA ///////////////////////////

    const {
        images = [],
        videos = [],
        mediaToDelete = [],
    } = media;

    if (
        !Array.isArray(images) ||
        !Array.isArray(videos) ||
        !Array.isArray(mediaToDelete)
    ) {
        throw generateError("Invalid media data", 400);
    }

    // Prevent duplicate media IDs
    const mediaToDeleteIds = [...new Set(mediaToDelete)];

    // Validate uploaded images
    const invalidImages = images.some((file) => {
        return (
            !file ||
            typeof file.public_id !== "string" ||
            !file.public_id.trim() ||
            typeof file.url !== "string" ||
            !file.url.trim() ||
            file.resource_type !== "image"
        );
    });

    // Validate uploaded videos
    const invalidVideos = videos.some((file) => {
        return (
            !file ||
            typeof file.public_id !== "string" ||
            !file.public_id.trim() ||
            typeof file.url !== "string" ||
            !file.url.trim() ||
            file.resource_type !== "video"
        );
    });

    if (invalidImages || invalidVideos) {
        throw generateError("Invalid uploaded media data", 400);
    }

    /////////////////////////// INCOMING DATA ///////////////////////////

    const updateData = { ...data };

    // Listing type and category cannot be changed
    if (
        updateData.type !== undefined ||
        updateData.categoryId !== undefined
    ) {
        throw generateError(
            "Listing type or Category cannot be changed after creation",
            400
        );
    }

    // Parse specifications JSON
    if (typeof updateData.specifications === "string") {
        try {
            updateData.specifications = JSON.parse(
                updateData.specifications
            );
        } catch {
            throw generateError("Invalid specifications JSON", 400);
        }
    }

    if (
        updateData.specifications &&
        typeof updateData.specifications === "object" &&
        !Array.isArray(updateData.specifications)
    ) {
        const { negotiable, ...restSpecs } = updateData.specifications;
        updateData.specifications = restSpecs;
    }

    // Reject unsupported fields
    const unknownFields = Object.keys(updateData).filter(
        (field) => !ALLOWED_UPDATE_FIELDS.includes(field)
    );

    if (unknownFields.length > 0) {
        throw generateError(
            `Unsupported update fields: ${unknownFields.join(", ")}`,
            400
        );
    }

    /////////////////////////// VALIDATE NUMERIC FIELDS ///////////////////////////

    if (updateData.price !== undefined) {
        updateData.price = normalizeMoney(updateData.price, "Listing price");
    }

    if (updateData.totalQuantity !== undefined) {
        updateData.totalQuantity = normalizeQuantity(
            updateData.totalQuantity,
            "Listing total quantity"
        );
    }

    if (updateData.minimumOrderQuantity !== undefined) {
        updateData.minimumOrderQuantity = normalizeQuantity(
            updateData.minimumOrderQuantity,
            "Listing minimum quantity"
        );
    }

    /////////////////////////// UPDATE LISTING ///////////////////////////

    let mediaRecordsToDelete = [];

    const updatedListing = await prisma.$transaction(
        async (tx) => {
            if (typeof listingId !== "string" || !UUID_PATTERN.test(listingId)) {
                throw generateError("listingId must be a valid UUID", 400);
            }
            await tx.$queryRaw`SELECT "id" FROM "Listing" WHERE "id" = ${listingId}::uuid FOR UPDATE`;

            // Find listing inside the user's company
            const listing = await tx.listing.findFirst({
                where: {
                    id: listingId,
                    companyId,
                },
                include: {
                    media: true,
                    purchaseRequests: true,
                    category: true,
                    auction: true,
                    company: { select: { isPlatformAccount: true } },
                },
            });

            if (!listing) {
                throw generateError("Listing not found", 404);
            }

            if (listing.company.isPlatformAccount) {
                throw generateError("The platform company cannot update marketplace listings", 403);
            }

            if (
                listing.auction &&
                ["SCHEDULED", "ACTIVE", "AWAITING_WINNER_PAYMENT", "OFFERED_TO_SECOND_BIDDER"]
                    .includes(listing.auction.status)
            ) {
                throw generateError("An active auction listing cannot be modified", 409);
            }

            /////////////////////////// PERMISSIONS ///////////////////////////

            const roleNames = getRoleNames(roles);

            const isOwnerOrAdmin = roleNames.some((role) =>
                ["OWNER", "ADMIN"].includes(role)
            );

            const isCreator = listing.createdById === userId;

            if (!isOwnerOrAdmin && !isCreator) {
                throw generateError(
                    "You are not allowed to update this listing",
                    403
                );
            }

            /////////////////////////// LISTING STATUS ///////////////////////////

            if (listing.status === "SOLD") {
                throw generateError(
                    "Sold listings cannot be updated",
                    400
                );
            }

            if (listing.status === "ARCHIVED") {
                throw generateError(
                    "Archived listings cannot be updated",
                    409
                );
            }

            if (!["DRAFT", "REJECTED"].includes(listing.status)) {
                throw generateError(
                    "Published listings are view-only and cannot be edited",
                    409
                );
            }

            /////////////////////////// PURCHASE REQUESTS ///////////////////////////

            const activeRequests = listing.purchaseRequests.filter(
                (request) =>
                    ACTIVE_REQUEST_STATUSES.includes(request.status)
            );

            const committedRequests = activeRequests.filter(
                (request) =>
                    COMMITTED_REQUEST_STATUSES.includes(request.status)
            );

            /////////////////////////// DETECT ACTUAL CHANGES ///////////////////////////

            const effectiveUpdateData = {};

            for (const [field, newValue] of Object.entries(updateData)) {
                const oldValue = listing[field];

                let hasChange;

                if (
                    [
                        "price",
                        "totalQuantity",
                        "minimumOrderQuantity",
                    ].includes(field)
                ) {
                    hasChange = oldValue === null
                        ? newValue !== null
                        : !toDecimal(newValue).equals(toDecimal(oldValue));
                } else {
                    hasChange = !areValuesEqual(
                        newValue,
                        oldValue
                    );
                }

                if (hasChange) {
                    effectiveUpdateData[field] = newValue;
                }
            }

            const isPriceChanged =
                effectiveUpdateData.price !== undefined;

            const isTotalQuantityChanged =
                effectiveUpdateData.totalQuantity !== undefined;

            const isMinimumOrderQuantityChanged =
                effectiveUpdateData.minimumOrderQuantity !== undefined;

            const isMaterialDetailsChanged =
                MATERIAL_DETAIL_FIELDS.some(
                    (field) =>
                        effectiveUpdateData[field] !== undefined
                );

            /////////////////////////// FIXED LISTING RULES ///////////////////////////

            // Price cannot change while committed requests exist
            if (
                listing.type === "FIXED" &&
                isPriceChanged &&
                committedRequests.length > 0
            ) {
                throw generateError(
                    "Cannot change the price of a FIXED listing while approved or paid purchase requests exist",
                    409
                );
            }

            // Minimum order quantity is only for DYNAMIC listings
            if (
                listing.type === "FIXED" &&
                isMinimumOrderQuantityChanged
            ) {
                throw generateError(
                    "Minimum order quantity is only allowed for DYNAMIC listings",
                    400
                );
            }

            // Material details cannot change on FIXED listings
            // while committed requests exist
            if (
                listing.type === "FIXED" &&
                isMaterialDetailsChanged &&
                committedRequests.length > 0
            ) {
                throw generateError(
                    "Cannot change material details while approved or paid requests exist on a FIXED listing",
                    409
                );
            }

            if (
                listing.type === "FIXED" &&
                isTotalQuantityChanged &&
                committedRequests.length > 0
            ) {
                throw generateError(
                    "Cannot change quantity while approved or paid purchase requests exist on a FIXED listing",
                    409
                );
            }

            /////////////////////////// QUANTITY RULES ///////////////////////////

            const currentTotalQuantity = listing.totalQuantity;
            const currentAvailableQuantity = listing.availableQuantity;
            const currentReservedQuantity = listing.reservedQuantity;
            const newTotalQuantity = isTotalQuantityChanged
                ? toDecimal(effectiveUpdateData.totalQuantity)
                : currentTotalQuantity;
            const consumedQuantity = currentTotalQuantity
                .minus(currentAvailableQuantity)
                .minus(currentReservedQuantity);
            if (consumedQuantity.lessThan(0)) {
                throw generateError("Listing inventory is inconsistent", 409);
            }
            const openApprovedQuantity = committedRequests.reduce(
                (total, request) => (
                    request.status === "APPROVED" && !request.inventoryReserved
                        ? total.plus(request.requestedQuantity)
                        : total
                ),
                toDecimal(0)
            );
            const minimumAvailableQuantity = consumedQuantity
                .plus(currentReservedQuantity)
                .plus(openApprovedQuantity);

            if (listing.type === "DYNAMIC") {
                if (newTotalQuantity.lessThan(minimumAvailableQuantity)) {
                    throw generateError(
                        "Total quantity cannot be reduced below sold, reserved, and approved quantities",
                        409
                    );
                }

                // Validate minimum order quantity
                const newMinimumOrderQuantity =
                    isMinimumOrderQuantityChanged
                        ? toDecimal(effectiveUpdateData.minimumOrderQuantity)
                        : listing.minimumOrderQuantity;

                if (
                    newMinimumOrderQuantity === null ||
                    newMinimumOrderQuantity.lessThanOrEqualTo(0)
                ) {
                    throw generateError(
                        "Minimum order quantity must be greater than zero",
                        400
                    );
                }

                if (newMinimumOrderQuantity.greaterThan(newTotalQuantity)) {
                    throw generateError(
                        "Minimum order quantity cannot exceed total quantity",
                        400
                    );
                }
            }

            /////////////////////////// VALIDATE MEDIA IDS ///////////////////////////

            mediaRecordsToDelete = listing.media.filter(
                (item) => mediaToDeleteIds.includes(item.id)
            );

            if (
                mediaRecordsToDelete.length !==
                mediaToDeleteIds.length
            ) {
                throw generateError(
                    "Some media IDs do not belong to this listing",
                    400
                );
            }

            // Media remaining after deletion
            const remainingMedia = listing.media.filter(
                (item) => !mediaToDeleteIds.includes(item.id)
            );

            const removedImagesCount = mediaRecordsToDelete.filter(
                (item) => item.type === "IMAGE"
            ).length;

            const removedVideosCount = mediaRecordsToDelete.filter(
                (item) => item.type === "VIDEO"
            ).length;

            const isImagesChanged = images.length > 0 || removedImagesCount > 0;
            const isVideosChanged = videos.length > 0 || removedVideosCount > 0;

            // Calculate final media counts
            const finalImagesCount =
                remainingMedia.filter(
                    (item) => item.type === "IMAGE"
                ).length + images.length;

            const finalVideosCount =
                remainingMedia.filter(
                    (item) => item.type === "VIDEO"
                ).length + videos.length;

            if (
                isImagesChanged &&
                (finalImagesCount < 3 || finalImagesCount > 10)
            ) {
                throw generateError(
                    "Listing must contain 3-10 images",
                    400
                );
            }

            if (
                isVideosChanged &&
                (finalVideosCount < 1 || finalVideosCount > 2)
            ) {
                throw generateError(
                    "Listing must contain 1-2 videos",
                    400
                );
            }

            /////////////////////////// PREPARE UPDATE DATA ///////////////////////////

            const finalUpdateData = {
                ...effectiveUpdateData,
            };

            // Calculate available quantity automatically
            if (isTotalQuantityChanged) {
                finalUpdateData.availableQuantity =
                    listing.type === "DYNAMIC"
                        ? newTotalQuantity
                            .minus(consumedQuantity)
                            .minus(currentReservedQuantity)
                        : newTotalQuantity;
            }

            const hasMediaChanges =
                images.length > 0 ||
                videos.length > 0 ||
                mediaToDeleteIds.length > 0;

            const hasListingChanges =
                Object.keys(effectiveUpdateData).length > 0 ||
                hasMediaChanges;

            if (!hasListingChanges) {
                throw generateError("No changes provided", 400);
            }

            /////////////////////////// DYNAMIC SNAPSHOTS ///////////////////////////

            // Preserve the old listing details for committed requests
            const shouldSaveSnapshot =
                listing.type === "DYNAMIC" &&
                committedRequests.length > 0 &&
                (
                    isPriceChanged ||
                    isMaterialDetailsChanged ||
                    isTotalQuantityChanged
                );

            if (shouldSaveSnapshot) {
                const oldListingSnapshot =
                    createListingSnapshot(listing);

                for (const request of committedRequests) {
                    // Never overwrite an existing snapshot
                    if (request.listingSnapshot == null) {
                        await tx.purchaseRequest.update({
                            where: {
                                id: request.id,
                            },
                            data: {
                                listingSnapshot: oldListingSnapshot,
                            },
                        });
                    }
                }
            }

            /////////////////////////// UPDATE PENDING REQUESTS ///////////////////////////

            if (
                isPriceChanged &&
                activeRequests.length > 0
            ) {
                // Pending buyers must accept the new price
                await tx.purchaseRequest.updateMany({
                    where: {
                        listingId,
                        status: {
                            in: [
                                "PENDING",
                                "PRICE_CHANGE_PENDING",
                            ],
                        },
                    },
                    data: {
                        status: "PRICE_CHANGE_PENDING",
                    },
                });
            }

            // Return edited listing back to review queue
            finalUpdateData.status = "PENDING_AI_REVIEW";
            finalUpdateData.publishedAt = null;

            /////////////////////////// DELETE OLD MEDIA RECORDS ///////////////////////////

            if (mediaToDeleteIds.length > 0) {
                await tx.listingMedia.deleteMany({
                    where: {
                        id: {
                            in: mediaToDeleteIds,
                        },
                        listingId,
                    },
                });
            }

            /////////////////////////// CREATE NEW MEDIA RECORDS ///////////////////////////

            const lastDisplayOrder = remainingMedia.reduce(
                (max, item) =>
                    Math.max(max, item.displayOrder),
                -1
            );

            const newMediaRecords = [
                ...images.map((file, index) => ({
                    listingId,
                    url: file.url,
                    publicId: file.public_id,
                    resourceType: file.resource_type,
                    type: "IMAGE",
                    displayOrder:
                        lastDisplayOrder + index + 1,
                })),

                ...videos.map((file, index) => ({
                    listingId,
                    url: file.url,
                    publicId: file.public_id,
                    resourceType: file.resource_type,
                    type: "VIDEO",
                    displayOrder:
                        lastDisplayOrder +
                        images.length +
                        index +
                        1,
                })),
            ];

            if (newMediaRecords.length > 0) {
                await tx.listingMedia.createMany({
                    data: newMediaRecords,
                });
            }

            /////////////////////////// UPDATE LISTING ///////////////////////////

            const result = await tx.listing.update({
                where: {
                    id: listingId,
                },
                data: finalUpdateData,
                include: {
                    media: true,
                    category: true,
                    purchaseRequests: true,
                },
            });

            await notifySiteAdmins(tx, {
                eventKey: `listing-resubmitted:${listingId}:${Date.now()}`,
                type: "LISTING_SUBMITTED",
                message: "An updated listing was submitted for review.",
                resourceType: "Listing",
                resourceId: listingId,
            });

            return result;
        }
    );

    /////////////////////////// DELETE OLD CLOUDINARY FILES ///////////////////////////

    const cloudinaryFilesToDelete =
        mediaRecordsToDelete.filter(
            (item) =>
                item.publicId &&
                item.resourceType
        );

    await Promise.allSettled(
        cloudinaryFilesToDelete.map((item) =>
            deleteFromCloudinary(
                item.publicId,
                item.resourceType
            )
        )
    );

    return updatedListing;
};

export { updateListingService };

export default updateListingService;
