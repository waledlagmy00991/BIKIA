
import { prisma } from "../../../config/db.js";

import generateError from "../../../utils/generate.error.js";

import deleteFromCloudinary from "../../../utils/delete.from.cloudinary.js";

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
        updateData.price = Number(updateData.price);

        if (
            !Number.isFinite(updateData.price) ||
            updateData.price <= 0
        ) {
            throw generateError("Invalid listing price", 400);
        }
    }

    if (updateData.totalQuantity !== undefined) {
        updateData.totalQuantity = Number(
            updateData.totalQuantity
        );

        if (
            !Number.isFinite(updateData.totalQuantity) ||
            updateData.totalQuantity <= 0
        ) {
            throw generateError(
                "Invalid listing total quantity",
                400
            );
        }
    }

    if (updateData.minimumOrderQuantity !== undefined) {
        updateData.minimumOrderQuantity = Number(
            updateData.minimumOrderQuantity
        );

        if (
            !Number.isFinite(updateData.minimumOrderQuantity) ||
            updateData.minimumOrderQuantity <= 0
        ) {
            throw generateError(
                "Invalid listing minimum quantity",
                400
            );
        }
    }

    /////////////////////////// UPDATE LISTING ///////////////////////////

    let mediaRecordsToDelete = [];

    const updatedListing = await prisma.$transaction(
        async (tx) => {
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
                },
            });

            if (!listing) {
                throw generateError("Listing not found", 404);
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
                    hasChange =
                        Number(newValue) !== Number(oldValue);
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

            /////////////////////////// QUANTITY RULES ///////////////////////////

            const currentTotalQuantity = Number(
                listing.totalQuantity
            );

            const currentReservedQuantity = Number(
                listing.reservedQuantity
            );

            const newTotalQuantity = isTotalQuantityChanged
                ? Number(effectiveUpdateData.totalQuantity)
                : currentTotalQuantity;

            if (listing.type === "DYNAMIC") {
                // Total quantity cannot be less than reserved quantity
                if (newTotalQuantity < currentReservedQuantity) {
                    throw generateError(
                        "Total quantity cannot be less than reserved quantity",
                        400
                    );
                }

                // Validate minimum order quantity
                const newMinimumOrderQuantity =
                    isMinimumOrderQuantityChanged
                        ? Number(
                            effectiveUpdateData.minimumOrderQuantity
                        )
                        : listing.minimumOrderQuantity === null
                            ? null
                            : Number(listing.minimumOrderQuantity);

                if (
                    newMinimumOrderQuantity === null ||
                    !Number.isFinite(newMinimumOrderQuantity) ||
                    newMinimumOrderQuantity <= 0
                ) {
                    throw generateError(
                        "Minimum order quantity must be greater than zero",
                        400
                    );
                }

                if (
                    newMinimumOrderQuantity > newTotalQuantity
                ) {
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
                finalImagesCount < 3 ||
                finalImagesCount > 10 ||
                finalVideosCount < 1 ||
                finalVideosCount > 2
            ) {
                throw generateError(
                    "Listing must contain 3-10 images and 1-2 videos",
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
                        ? newTotalQuantity - currentReservedQuantity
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

            // No AI Review: keep the current listing status unchanged.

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
