BEGIN;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "PurchaseRequest"
    WHERE "status" = 'APPROVED'
      AND "agreedUnitPrice" IS NULL
  ) THEN
    RAISE EXCEPTION 'Cannot backfill an approved purchase request without an agreed unit price';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM "PurchaseRequest"
    WHERE "status" = 'APPROVED'
      AND ROUND(("requestedQuantity" * "agreedUnitPrice")::numeric, 2) > 9999999999999999.99
  ) THEN
    RAISE EXCEPTION 'An approved purchase total exceeds the Order amount column capacity';
  END IF;
END;
$$;

UPDATE "PurchaseRequest"
SET
  "inventoryReserved" = true,
  "paymentDeadline" = CASE
    WHEN "responseDeadline" IS NOT NULL THEN "responseDeadline" + INTERVAL '24 hours'
    ELSE "updatedAt" + INTERVAL '72 hours'
  END
WHERE "status" = 'APPROVED';

INSERT INTO "Order" (
  "id",
  "auctionId",
  "listingId",
  "winningBidId",
  "purchaseRequestId",
  "buyerCompanyId",
  "sellerCompanyId",
  "buyerUserId",
  "amount",
  "escrowAmount",
  "quantity",
  "unitPrice",
  "productSnapshot",
  "status",
  "shippingStatus",
  "paidAt",
  "escrowReleaseAt",
  "createdAt",
  "updatedAt"
)
SELECT
  gen_random_uuid(),
  NULL,
  listing."id",
  NULL,
  request."id",
  request."buyerCompanyId",
  listing."companyId",
  request."buyerUserId",
  ROUND((request."requestedQuantity" * request."agreedUnitPrice")::numeric, 2),
  0,
  request."requestedQuantity",
  request."agreedUnitPrice",
  COALESCE(
    request."listingSnapshot",
    jsonb_build_object(
      'title', listing."title",
      'price', request."agreedUnitPrice"::text,
      'condition', listing."condition",
      'defects', listing."defects",
      'specifications', listing."specifications"
    )
  ),
  'AWAITING_PAYMENT',
  'NOT_STARTED',
  NULL,
  NULL,
  request."createdAt",
  CURRENT_TIMESTAMP
FROM "PurchaseRequest" AS request
JOIN "Listing" AS listing ON listing."id" = request."listingId"
WHERE request."status" = 'APPROVED'
  AND request."agreedUnitPrice" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "Order" AS existing
    WHERE existing."purchaseRequestId" = request."id"
  );

COMMIT;
