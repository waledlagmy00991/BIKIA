import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { NOTIFICATION_TYPES } from "../src/features/notifications/notification.constants.js";

test("notification constants contain every required notification event", () => {
    const required = [
        "COMPANY_VERIFICATION_SUBMITTED",
        "COMPANY_VERIFICATION_APPROVED",
        "COMPANY_VERIFICATION_REJECTED",
        "COMPANY_DOCUMENTS_REQUIRED",
        "LISTING_PUBLISHED",
        "LISTING_REJECTED",
        "LISTING_UPDATED",
        "LISTING_DELETED",
        "LISTING_SOLD_OUT",
        "AUCTION_PARTICIPANT_JOINED",
        "AUCTION_MIN_PARTICIPANTS_REACHED",
        "AUCTION_SCHEDULED",
        "AUCTION_EXTENDED",
        "AUCTION_CANCELLED",
        "AUCTION_STARTED",
        "AUCTION_ENDING_SOON",
        "AUCTION_ENDED",
        "AUCTION_NEW_BID",
        "AUCTION_BID_PLACED",
        "AUCTION_SELLER_APPROVAL_REQUIRED",
        "AUCTION_OUTBID",
        "AUCTION_JOINED",
        "AUCTION_DEPOSIT_FORFEITED",
        "AUCTION_DEPOSIT_REFUNDED",
        "AUCTION_WINNER_PAYMENT_REQUIRED",
        "AUCTION_BID_LEADING",
        "AUCTION_WON",
        "AUCTION_WINNER_OFFER_REJECTED",
        "AUCTION_LOST",
        "AUCTION_NO_SALE",
        "AUCTION_RESERVE_NOT_MET",
        "WALLET_SPX_PURCHASED",
        "WALLET_PAYMENT_FAILED",
        "COIN_PURCHASE_FAILED",
        "WALLET_DEPOSIT_LOCKED",
        "WALLET_DEPOSIT_RELEASED",
        "WALLET_CREDITED",
        "WALLET_DEBITED",
        "WALLET_REFUNDED",
        "WALLET_REFUND_FAILED",
        "INSPECTION_REQUESTED",
        "INSPECTION_REQUEST_CREATED",
        "INSPECTION_REQUEST_PAID",
        "INSPECTION_ACCEPTED",
        "INSPECTION_REJECTED",
        "INSPECTION_REPORT_READY",
        "COMPANY_MEMBER_ADDED",
        "COMPANY_MEMBER_REMOVED",
        "COMPANY_MEMBER_ROLE_UPDATED",
        "ADMIN_SYSTEM_ALERT",
        "ORDER_PAYMENT_CONFIRMED",
        "ORDER_DISPUTE_OPENED",
        "ORDER_DISPUTE_RESOLVED",
        "ORDER_SHIPPING_UPDATED",
        "ORDER_DELIVERY_CONFIRMED",
        "ORDER_COMPLETED",
        "ESCROW_RELEASED",
        "PURCHASE_REQUEST_APPROVED",
        "PURCHASE_REQUEST_CANCELLED",
        "PURCHASE_REQUEST_CREATED",
        "PURCHASE_REQUEST_EXPIRED",
        "PURCHASE_REQUEST_REJECTED",
    ];

    for (const type of required) {
        assert.equal(NOTIFICATION_TYPES[type], type);
    }
});

test("Prisma notification types remain string-backed until an enum is introduced", () => {
    const schema = fs.readFileSync(
        new URL("../prisma/schema.prisma", import.meta.url),
        "utf8"
    );
    assert.doesNotMatch(schema, /enum\s+NotificationType\b/);
    assert.match(schema, /type\s+String\b/);
});
