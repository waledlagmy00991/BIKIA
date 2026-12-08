import { writeNotifications } from "./user.notification.service.js";

/**
 * Tells buyers whose saved interests match a listing that just went live.
 *
 * Called from reviewListing inside the transaction that flips the listing to PUBLISHED, so a
 * notification exists only if the publish commits. Recipients come from UserInterest joined to
 * MaterialCategory: an interest in the listing's own category or in its parent category both
 * count, and members of the seller's own company are skipped. Delivery and de-duplication stay
 * theirs: writeNotifications filters to ACTIVE users and skips duplicates on (userId, eventKey).
 *
 * One notification type is added for this, LISTING_PUBLISHED_INTEREST. Nothing else about their
 * notification stack changes.
 */
const notifyInterestedUsers = async (tx, listing) => {
    if (!listing?.id || !listing?.categoryId) {
        return 0;
    }

    const category = await tx.materialCategory.findUnique({
        where: { id: listing.categoryId },
        select: { id: true, name: true, parentCategoryId: true },
    });
    if (!category) {
        return 0;
    }

    const categoryIds = [category.id, category.parentCategoryId].filter(Boolean);
    const interests = await tx.userInterest.findMany({
        where: { categoryId: { in: categoryIds } },
        select: { userId: true },
        distinct: ["userId"],
    });
    if (interests.length === 0) {
        return 0;
    }

    const sellerMembers = listing.companyId
        ? await tx.user.findMany({
              where: { companyId: listing.companyId },
              select: { id: true },
          })
        : [];
    const skip = new Set(sellerMembers.map((member) => member.id));

    const recipientIds = interests
        .map((interest) => interest.userId)
        .filter((userId) => !skip.has(userId));
    if (recipientIds.length === 0) {
        return 0;
    }

    return writeNotifications(tx, recipientIds, {
        eventKey: `listing-published-interest:${listing.id}`,
        type: "LISTING_PUBLISHED_INTEREST",
        message: `إعلان جديد في ${category.name}: ${listing.title}`,
        resourceType: "Listing",
        resourceId: listing.id,
        payload: {
            listingId: listing.id,
            title: listing.title,
            categoryId: category.id,
            categoryName: category.name,
            price:
                listing.price === null || listing.price === undefined
                    ? null
                    : String(listing.price),
            unit: listing.unit ?? null,
            companyId: listing.companyId ?? null,
        },
    });
};

export { notifyInterestedUsers };
export default notifyInterestedUsers;
