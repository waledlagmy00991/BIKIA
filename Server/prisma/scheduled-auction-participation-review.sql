-- Read-only inventory for reviewing legacy SCHEDULED auctions before any backfill.
SELECT
    a."id" AS "auctionId",
    l."id" AS "listingId",
    l."title" AS "listingTitle",
    l."status" AS "listingStatus",
    l."publishedAt",
    CASE
        WHEN l."publishedAt" IS NOT NULL
            THEN l."publishedAt" + INTERVAL '5 days'
        ELSE NULL
    END AS "publicationBasedDeadline",
    a."startsAt" AS "legacyStartsAt",
    a."endsAt" AS "legacyEndsAt",
    a."originalEndsAt" AS "legacyOriginalEndsAt",
    COUNT(DISTINCT d."companyId") FILTER (WHERE d."status" = 'PAID')
        AS "paidParticipantCompanyCount",
    CASE
        WHEN l."publishedAt" IS NULL THEN 'MISSING_PUBLISHED_AT'
        WHEN a."startsAt" IS NOT NULL
            AND a."startsAt" IS DISTINCT FROM l."publishedAt" + INTERVAL '5 days'
            THEN 'LEGACY_START_DIFFERS'
        WHEN l."publishedAt" + INTERVAL '5 days' <= CURRENT_TIMESTAMP
            THEN 'PUBLICATION_DEADLINE_PASSED'
        ELSE 'FUTURE_DEADLINE_REVIEW'
    END AS "reviewReason"
FROM "Auction" a
JOIN "Listing" l ON l."id" = a."listingId"
LEFT JOIN "AuctionDeposit" d ON d."auctionId" = a."id"
WHERE a."status" = 'SCHEDULED'
GROUP BY
    a."id",
    l."id",
    l."title",
    l."status",
    l."publishedAt",
    a."startsAt",
    a."endsAt",
    a."originalEndsAt",
    a."createdAt"
ORDER BY l."publishedAt" ASC NULLS FIRST, a."createdAt" ASC;
