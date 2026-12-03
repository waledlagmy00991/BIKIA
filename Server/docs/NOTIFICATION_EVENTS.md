# User Notifications

User-facing notifications are stored separately from SITE_ADMIN
`AdminNotification` records. Each notification belongs to one user. When an
event has a stable deduplication key, it is unique per user; `eventKey` may be
null for non-deduplicated notifications. Producers use `createMany` with
`skipDuplicates`, so retrying the same keyed event does not create duplicate
feed items. Internal support notes and internal ticket messages are never
copied into user notifications.

## API

All routes require the existing access token and scope reads/updates to the
authenticated `userId`. They are mounted under both `/api/notifications` and
`/api/v1/notifications`.

- `GET /api/notifications?page=1&limit=20&unreadOnly=true|false` returns
  `data.notifications`, pagination metadata, and the unread count.
  `unread=true|false` is retained as a query alias.
- `GET /api/notifications/unread-count` returns `{ "unreadCount": number }`.
- `PATCH /api/notifications/:notificationId/read` marks one owned notification
  read; another user's notification is returned as not found.
- `PATCH /api/notifications/read-all` marks all of the current user's unread
  notifications read.
- `DELETE /api/notifications/:notificationId` soft-deletes one owned
  notification; it is excluded from subsequent feed and unread-count queries.

`page` must be a positive integer; `limit` must be between 1 and 100. The
`unread` and `unreadOnly` filters accept only the strings `true` and `false`;
do not send both at once. All mutations return 404 for notifications that do
not belong to the authenticated user or have already been deleted.

The notification enum and soft-delete column are introduced by the
`20261203134500_in_app_notifications` migration. Apply that migration before
deploying code that writes or queries the new notification fields. The
migration has not been applied as part of this implementation.

## Emitted events

| Event type | Recipient / trigger |
|---|---|
| `PURCHASE_REQUEST_CREATED` | Active seller-company members when a buyer submits a request |
| `PURCHASE_REQUEST_APPROVED` | Requesting user after seller approval and Order creation |
| `PURCHASE_REQUEST_REJECTED` | Requesting user after seller rejection |
| `PURCHASE_REQUEST_CANCELLED` | Active seller-company members after buyer cancellation |
| `PURCHASE_REQUEST_EXPIRED` | Requesting user and seller-company members after payment deadline or inventory invalidation |
| `ORDER_PAYMENT_CONFIRMED` | Buyer and active seller-company members after auction or fixed-price payment |
| `ORDER_SHIPPING_UPDATED` | Buyer after seller moves an order to PROCESSING or SHIPPED |
| `ORDER_DELIVERY_CONFIRMED` | Seller-company members after buyer delivery confirmation |
| `ORDER_DISPUTE_OPENED` | Buyer, seller-company members, and SITE_ADMIN notification feed |
| `ORDER_DISPUTE_RESOLVED` | Buyer and seller-company members after SITE_ADMIN resolution |
| `ORDER_COMPLETED` | Buyer and seller-company members after timed escrow release |
| `AUCTION_JOINED`, `AUCTION_PARTICIPANT_JOINED` | Participant and seller-company members after a paid auction deposit |
| `AUCTION_OUTBID`, `AUCTION_BID_PLACED` | Previous bidder and seller-company members after a new bid |
| `AUCTION_WINNER_PAYMENT_REQUIRED` | Selected winner or second bidder when their payment window begins |
| `AUCTION_DEPOSIT_REFUNDED`, `AUCTION_DEPOSIT_FORFEITED` | Auction participant when their deposit is settled |
| `AUCTION_CLOSED` | Seller-company members when the auction closes without a sale |
| `INSPECTION_REQUEST_PAID`, `INSPECTION_REQUEST_CREATED` | Requester, seller-company members, and SITE_ADMIN notification feed |
| `COMPANY_VERIFICATION_UPDATED` | Active members of the company whose verification was reviewed |
| `LISTING_REVIEW_UPDATED` | Active members of the listing's company after a review decision |
| `SUPPORT_TICKET_CREATED` | Active SUPPORT_TEAM users when a user opens a ticket |
| `SUPPORT_TICKET_REPLY` | Ticket owner, assigned support user, or active support team after a public reply |
| `SUPPORT_TICKET_STATUS`, `SUPPORT_TICKET_ASSIGNED` | Ticket owner or assigned support user after a status/assignment change |
| `SUPPORT_REPORT_CREATED`, `SUPPORT_REPORT_STATUS` | Active SUPPORT_TEAM users or the report author |
| `SUPPORT_REPORT_ESCALATED`, `SUPPORT_LISTING_ESCALATED`, `SUPPORT_AUCTION_ESCALATED`, `SUPPORT_DISPUTE_ESCALATED` | SITE_ADMIN notification feed; report author is also informed for report escalation |
| `DISPUTE_EVIDENCE_ADDED` | Active SUPPORT_TEAM users when a party adds evidence |

SITE_ADMIN notifications remain in the existing administrative feed. Support
escalations do not resolve disputes or perform financial actions.

## Privacy and implementation notes

- Ticket owners receive notifications for public staff replies only.
- Internal ticket messages and investigation notes do not generate user
  notifications.
- Notifications contain generic event descriptions and resource IDs; support
  findings, payment credentials, and internal notes are not copied into the
  payload.
- Notification storage uses cascading deletion with the owning user, and has
  indexes for per-user unread feeds and resource lookup.
