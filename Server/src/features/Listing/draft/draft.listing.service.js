import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";
import { checkExists } from "../../../utils/check.model.existence.js";
import { toDecimal } from "../../auction/money.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ACTIVE_AUCTION_STATUSES = [
    "SCHEDULED",
    "ACTIVE",
    "AWAITING_WINNER_PAYMENT",
    "OFFERED_TO_SECOND_BIDDER",
];

const DRAFT_UPDATE_FIELDS = [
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

const getRoleNames = (roles) => {
    if (!roles) return [];
    const list = Array.isArray(roles) ? roles : [roles];
    return list
        .map((role) => {
            if (typeof role === "string") return role;
            if (typeof role === "object" && role !== null) return role.name ?? role.role ?? null;
            return null;
        })
        .filter(Boolean);
};

const assertCompanyCanList = async (db, companyId) => {
    const company = await checkExists(db.company, { id: companyId });
    if (!company) {
        throw generateError("Company not found", 404);
    }
    if (company.isPlatformAccount) {
        throw generateError("The platform company cannot create marketplace listings", 403);
    }
    if (company.verificationStatus !== "VERIFIED") {
        throw generateError("Your company must be verified to create a listing", 403);
    }
    return company;
};

const createDraftListingService = async ({ data, userId, companyId, media = { images: [], videos: [] } }) => {
    const company = await assertCompanyCanList(prisma, companyId);

    const category = await checkExists(prisma.materialCategory, { id: data.categoryId });
    if (!category) {
        throw generateError("Material category not found", 404);
    }
    if (!category.isActive) {
        throw generateError("This material category is inactive", 400);
    }
    if (category.eligibility === "PROHIBITED") {
        throw generateError("This material is prohibited from being listed", 400);
    }

    const totalQuantity = data.totalQuantity ?? 0;

    const mediaRecords = [
        ...media.images.map((image, index) => ({
            url: image.url,
            type: "IMAGE",
            displayOrder: index,
            publicId: image.public_id,
            resourceType: image.resource_type,
        })),
        ...media.videos.map((video, index) => ({
            url: video.url,
            type: "VIDEO",
            displayOrder: media.images.length + index,
            publicId: video.public_id,
            resourceType: video.resource_type,
        })),
    ];

    return prisma.listing.create({
        data: {
            title: data.title ?? "",
            description: data.description ?? "",
            type: data.type ?? "FIXED",
            salesMethod: "FIXED_PRICE",
            status: "DRAFT",
            price: data.price ?? 0,
            totalQuantity,
            availableQuantity: totalQuantity,
            minimumOrderQuantity: data.minimumOrderQuantity ?? null,
            unit: data.unit ?? "",
            condition: data.condition ?? "",
            storageRequirements: data.storageRequirements ?? null,
            defects: data.defects ?? null,
            specifications: data.specifications ?? null,
            governorate: data.governorate ?? "",
            city: data.city ?? "",
            fullAddress: data.fullAddress ?? "",
            shippingResponsibility: data.shippingResponsibility ?? "ANY",
            companyId: company.id,
            createdById: userId,
            managerId: userId,
            categoryId: category.id,
            media: { create: mediaRecords },
        },
        include: { media: true },
    });
};

const saveDraftListingService = async (listingId, data, companyId, userId, roles) => {
    if (typeof listingId !== "string" || !UUID_PATTERN.test(listingId)) {
        throw generateError("listingId must be a valid UUID", 400);
    }

    return prisma.$transaction(async (tx) => {
        const listing = await tx.listing.findFirst({
            where: { id: listingId, companyId },
            include: {
                auction: { select: { status: true } },
                company: { select: { isPlatformAccount: true } },
            },
        });

        if (!listing) {
            throw generateError("Listing not found", 404);
        }

        if (listing.company.isPlatformAccount) {
            throw generateError("The platform company cannot update marketplace listings", 403);
        }

        if (listing.auction && ACTIVE_AUCTION_STATUSES.includes(listing.auction.status)) {
            throw generateError("An active auction listing cannot be modified", 409);
        }

        const roleNames = getRoleNames(roles);
        const isOwnerOrAdmin = roleNames.some((role) => ["OWNER", "ADMIN"].includes(role));
        if (!isOwnerOrAdmin && listing.createdById !== userId) {
            throw generateError("You are not allowed to update this listing", 403);
        }

        if (listing.status === "SOLD") {
            throw generateError("Sold listings cannot be updated", 400);
        }

        if (listing.status === "ARCHIVED") {
            throw generateError("Archived listings cannot be updated", 409);
        }

        const draftData = {};
        for (const field of DRAFT_UPDATE_FIELDS) {
            if (data[field] !== undefined) {
                draftData[field] = data[field];
            }
        }

        if (draftData.totalQuantity !== undefined) {
            const currentTotal = toDecimal(listing.totalQuantity);
            const consumedQuantity = currentTotal
                .minus(toDecimal(listing.availableQuantity))
                .minus(toDecimal(listing.reservedQuantity));

            if (consumedQuantity.lessThan(0)) {
                throw generateError("Listing inventory is inconsistent", 409);
            }

            const nextTotal = toDecimal(draftData.totalQuantity);
            const reserved = toDecimal(listing.reservedQuantity);

            if (consumedQuantity.plus(reserved).greaterThan(nextTotal)) {
                throw generateError(
                    "Total quantity cannot be reduced below sold and reserved quantities",
                    409
                );
            }

            draftData.availableQuantity = listing.type === "DYNAMIC"
                ? nextTotal.minus(consumedQuantity).minus(reserved)
                : nextTotal;
        }

        return tx.listing.update({
            where: { id: listingId },
            data: {
                ...draftData,
                status: "DRAFT",
                publishedAt: null,
            },
            include: { media: true, category: true },
        });
    });
};

export { createDraftListingService, saveDraftListingService };
