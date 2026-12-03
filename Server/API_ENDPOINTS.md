# BIKIA Server API Endpoints

## Base URL

The local base URL below uses the server's default port:

```text
http://localhost:3000
```

Replace `http://localhost:3000` with the deployed server origin when using another environment. The server port is configured by `PORT` and defaults to `3000`.

For protected endpoints, send:

```http
Authorization: Bearer <accessToken>
```

For endpoints using the `refreshToken` cookie, make browser requests with credentials enabled (for example, `credentials: "include"` in `fetch`). Credentialed CORS allows the origin configured by `CLIENT_URL`; in development, it also allows `http://localhost:3001` and `http://127.0.0.1:3001`.

Path parameters such as `:listingId` and query values such as `{token}` are placeholders; replace them with actual values and URL-encode query values.

## Active endpoints

### Health

| Method | Full URL | Authentication |
|---|---|---|
| `GET` | `http://localhost:3000/api/health` | None |

### Authentication

| Method | Full URL | Authentication |
|---|---|---|
| `POST` | `http://localhost:3000/api/auth/register` | None |
| `POST` | `http://localhost:3000/api/auth/login` | None |
| `POST` | `http://localhost:3000/api/auth/logout` | `refreshToken` cookie |
| `GET` | `http://localhost:3000/api/auth/refresh-token` | `refreshToken` cookie |
| `GET` | `http://localhost:3000/api/auth/verify-email?token={token}` | Email verification token |
| `GET` | `http://localhost:3000/api/auth/me` | Access Token |
| `POST` | `http://localhost:3000/api/auth/forget-password` | None |
| `POST` | `http://localhost:3000/api/auth/reset-password?token={token}` | Password reset token |

Request bodies:

- `POST /api/auth/register` — JSON:

  ```json
  {
    "companyData": {
      "name": "Company name",
      "email": "company@example.com",
      "phone": "Company phone",
      "country": "Country",
      "city": "City",
      "street": "Street",
      "description": "Optional description"
    },
    "userData": {
      "name": "User name",
      "email": "user@example.com",
      "phone": "User phone",
      "password": "At least 8 characters"
    }
  }
  ```

- `POST /api/auth/login` — `{ "email": "...", "password": "..." }`
- `POST /api/auth/forget-password` — `{ "email": "..." }`
- `POST /api/auth/reset-password?token={token}` — `{ "newPassword": "..." }`
- `POST /api/auth/logout` and `GET /api/auth/refresh-token` use the refresh cookie.

### Invitations

| Method | Full URL | Authentication |
|---|---|---|
| `POST` | `http://localhost:3000/api/invitations/` | Access Token; `OWNER` or `ADMIN` |
| `POST` | `http://localhost:3000/api/invitations/resend` | Access Token; `OWNER` or `ADMIN` |
| `POST` | `http://localhost:3000/api/invitations/accept?token={token}` | None |
| `POST` | `http://localhost:3000/api/invitations/complete` | None |

Request bodies:

- Create/resend — `{ "email": "...", "roleName": "BUYER|SELLER|ADMIN|OWNER", "lang": "en|ar" }`. `lang` is optional.
- Accept — send the invitation token in the URL query string as shown above. The route is `POST`, not `GET`.
- Complete — `{ "token": "...", "name": "...", "phone": "...", "password": "...", "confirmTransfer": true }`. For a new user, `name`, `phone`, and `password` are required; existing users may need only the token unless confirming a company transfer.

### Listings

| Method | Full URL | Authentication |
|---|---|---|
| `GET` | `http://localhost:3000/api/listings/categories` | None |
| `POST` | `http://localhost:3000/api/listings/` | Access Token; `SELLER`, `ADMIN`, or `OWNER` |
| `PATCH` | `http://localhost:3000/api/listings/:listingId` | Access Token; `SELLER`, `ADMIN`, or `OWNER` |
| `DELETE` | `http://localhost:3000/api/listings/:listingId` | Access Token; `SELLER`, `ADMIN`, or `OWNER` |

The categories endpoint returns active categories. Replace `:listingId` with the listing UUID.

- Create uses `multipart/form-data`: send listing fields (`title`, `description`, `type`, `price`, `totalQuantity`, `minimumOrderQuantity` when `type` is `DYNAMIC`, `unit`, `condition`, `storageRequirements`, `defects`, `specifications`, `governorate`, `city`, `fullAddress`, `shippingResponsibility`, and `categoryId`) along with `images` and `videos` file fields. Creation requires 3–10 images and 1–2 videos.
- Update uses `multipart/form-data`; supported fields include listing details and optional new `images`/`videos`. `mediaToDelete`, if used, must be a JSON-encoded array of media IDs, for example `["id-1","id-2"]`.
- Delete has no request body.

There are no active `GET` routes for listing browse/search/detail in the current server router.

### Purchase requests

| Method | Full URL | Authentication |
|---|---|---|
| `POST` | `http://localhost:3000/api/purchase-requests/` | Access Token; service checks role |
| `PATCH` | `http://localhost:3000/api/purchase-requests/:requestId/approve` | Access Token; service checks role |
| `PATCH` | `http://localhost:3000/api/purchase-requests/:requestId/cancel` | Access Token |

Replace `:requestId` with the purchase request UUID.

- Create — JSON: `{ "listingId": "<listing UUID>", "requestedQuantity": 10 }`
- Approve and cancel — no request body.

### SPX wallet purchases

| Method | Full URL | Authentication |
|---|---|---|
| `POST` | `http://localhost:3000/api/coin-purchases` | Access Token; `OWNER`, `ADMIN`, `BUYER`, or `SELLER` |
| `GET` | `http://localhost:3000/api/coin-purchases/:id` | Access Token; `OWNER`, `ADMIN`, `BUYER`, or `SELLER`; same company |

- Create — JSON: `{ "amountEgp": "250.00" }`. Amounts must be between EGP 10.00 and EGP 100000.00, with at most two decimal places. The server calculates the matching SPX amount at 1 EGP = 1 SPX.
- A successful create response includes the purchase ID, pending status, EGP/SPX amounts, and Paymob checkout URL. No wallet balance is credited until a verified Paymob transaction callback is processed.
- Status returns only non-sensitive purchase details.

### Paymob webhook

| Method | Full URL | Authentication |
|---|---|---|
| `POST` | `http://localhost:3000/api/payments/paymob/webhook` | Paymob HMAC signature |

This callback must be configured as the Paymob Intention API `notification_url` and exposed over HTTPS in production. It is not authenticated with a user access token; the callback's HMAC is verified server-side.

### Company verification

| Method | Full URL | Intended authentication |
|---|---|---|
| `POST` | `http://localhost:3000/api/auth/company-verification/documents` | Access Token; `OWNER` |
| `GET` | `http://localhost:3000/api/auth/company-verification/me` | Access Token; `OWNER` |

Upload documents as `multipart/form-data` with file fields `commercialRegistration` and `taxRegistration` (PDF, JPEG, PNG, or WebP; up to 5 MB each).

## Auctions

All auction endpoints require an Access Token. The listing's company cannot participate in its own auction. Participation and bidding require an active user with an eligible role and a verified company.

| Method | Full URL | Authentication / behavior |
|---|---|---|
| `POST` | `http://localhost:3000/api/auctions/` | Create a fixed-quantity auction listing; `SELLER`, `ADMIN`, or `OWNER` |
| `GET` | `http://localhost:3000/api/auctions` | List published auctions |
| `GET` | `http://localhost:3000/api/auctions/:auctionId` | Auction details and your company's participation |
| `GET` | `http://localhost:3000/api/auctions/:auctionId/bids` | Up to 100 public bid amounts |
| `POST` | `http://localhost:3000/api/auctions/:auctionId/participants` | Join and pay the participation deposit from wallet |
| `POST` | `http://localhost:3000/api/auctions/:auctionId/bids` | Place a bid; JSON `{ "amount": 1100 }` |
| `POST` | `http://localhost:3000/api/auctions/:auctionId/inspections` | Request an inspection; optional JSON `{ "scheduledAt": "<ISO date>" }` |
| `POST` | `http://localhost:3000/api/auctions/:auctionId/pay` | Pay the selected winning bid from wallet |

Auction creation uses `multipart/form-data`: send `listingData` and `auctionData` as JSON strings, plus 3–10 `images` and 1–2 `videos`. Set `listingData.salesMethod` to `AUCTION`; the listing type is fixed and its quantity is sold as one lot. `auctionData` includes `startingPrice` and optional `reservePrice`.

The first two participating companies schedule the auction. The auction runs for 48 hours after it starts; a bid during the last five minutes extends the end by five minutes. The selected bidder has 24 hours to pay the full winning bid in SPX. Payment creates an order and locks the amount in platform escrow for 14 days. Inspection requests cost 200 SPX. Participation deposits are calculated by the server and cannot be supplied by the caller.

## Orders and disputes

| Method | Full URL | Authentication |
|---|---|---|
| `GET` | `http://localhost:3000/api/orders` | Access Token; member of buyer or seller company |
| `GET` | `http://localhost:3000/api/orders/:orderId` | Access Token; order participant company |
| `POST` | `http://localhost:3000/api/orders/:orderId/disputes` | Access Token; order participant company |

Open a dispute during escrow before the scheduled release time with JSON `{ "reason": "..." }`. A dispute freezes automatic escrow release. A SITE_ADMIN resolves it by releasing escrow to the seller or refunding the buyer.

## SUPPORT_TEAM operations

SUPPORT_TEAM accounts and SITE_ADMIN accounts can use the staff support routes below. Regular users can create and reply to their own tickets and submit reports or dispute evidence, but they cannot access internal notes or staff queues.

- `POST /api/support/tickets` — create a support ticket. Body: `{ "subject": "...", "description": "..." }`.
- `GET /api/support/tickets` — list the authenticated user's own tickets.
- `GET /api/support/tickets/:ticketId` — view a ticket owned by the authenticated user or a staff member.
- `POST /api/support/tickets/:ticketId/messages` — add a public reply as the ticket owner or staff member.
- `GET /api/support/tickets/manage` — staff ticket queue.
- `PATCH /api/support/tickets/:ticketId/status` — staff status update. Allowed values: `OPEN`, `IN_PROGRESS`, `WAITING_FOR_USER`, `RESOLVED`, `CLOSED`.
- `PATCH /api/support/tickets/:ticketId/assign` — assign to an active SUPPORT_TEAM user. Body: `{ "assigneeId": "<user UUID>" }`.
- `POST /api/support/tickets/:ticketId/reply` — staff public reply.
- `POST /api/support/tickets/:ticketId/internal-notes` — add an internal-only ticket note.

- `POST /api/support/reports` — regular user report. Body: `{ "resourceType": "LISTING|AUCTION|ORDER|DISPUTE|USER|COMPANY|OTHER", "resourceId": "<UUID>", "reason": "..." }`.
- `GET /api/support/reports/own` — list the authenticated user's reports.
- `GET /api/support/reports` — staff report queue.
- `GET /api/support/reports/:reportId` — report detail for staff or its owner.
- `PATCH /api/support/reports/:reportId/review` — staff review. Body: `{ "status": "UNDER_REVIEW|RESOLVED|DISMISSED", "resolutionReason": "optional" }`.
- `POST /api/support/reports/:reportId/escalate` — escalate to SITE_ADMIN.
- `POST /api/support/reports/:reportId/notes` — add an internal staff investigation note.

- `GET /api/support/listings` — AI-escalated listings currently in `PENDING_MANUAL_REVIEW`.
- `GET /api/support/listings/:listingId` — inspect listing, media, category, company, auction, and review history.
- `PATCH /api/support/listings/:listingId/review` — approve, reject, or request changes. Body: `{ "decision": "APPROVE|REJECT|REQUEST_CHANGES", "reason": "required for REJECT or REQUEST_CHANGES" }`.
- `POST /api/support/listings/:listingId/escalate` / `/notes` — escalate or add an internal listing investigation note.
- `GET /api/support/auctions` / `GET /api/support/auctions/:auctionId` — inspect auctions associated with AI-escalated listings.
- `PATCH /api/support/auctions/:auctionId/review` — record a support investigation decision. Body: `{ "decision":"INVESTIGATED|REQUEST_CHANGES|ESCALATE", "findings":"..." }`. This is an audit/investigation action only and never changes bids, winners, deposits, auction status, or financial values.
- `POST /api/support/auctions/:auctionId/notes` / `/escalate` — add investigation findings or escalate to SITE_ADMIN.

- `GET /api/support/orders` — staff order queue with optional `status`, `q`, `page`, and `limit`.
- `GET /api/support/orders/:orderId` — read order, parties, dispute, and wallet transaction history.
- `POST /api/support/orders/:orderId/notes` — add an internal investigation note. No order financial mutation is exposed.
- `GET /api/support/disputes` — staff dispute queue.
- `GET /api/support/disputes/:disputeId` — dispute, evidence, order, and transaction context.
- `POST /api/support/disputes/:disputeId/evidence` — buyer or seller company member submits evidence with `{ "description": "...", "url": "https://..." }`.
- `POST /api/support/disputes/:disputeId/notes` / `/escalate` — add internal findings or escalate for a final SITE_ADMIN decision.

- `GET /api/support/users/:userId` — read-only basic user, company, status, and role lookup.
- `GET /api/support/companies/:companyId` — read-only company, wallet, and user lookup.

SUPPORT_TEAM does not execute refund or escrow routes, cannot change wallet balances, cannot change bids or auction winners, and cannot make a final dispute decision. Those operations remain under `/api/admin`.

The existing implementation has no separate AI service or stored auction-AI findings. The support queue therefore uses the existing `PENDING_MANUAL_REVIEW` listing status; AI findings are preserved only when they already exist in `ListingReview` records. Auction, dispute, and report queues should not be assumed to contain AI findings until an actual implementation provides them.

### Responsibility separation

| Operation | Before | After |
|---|---|---|
| Listing review queue/detail | SITE_ADMIN-only | SUPPORT_TEAM operational queue/detail; SITE_ADMIN retains read-only oversight |
| Listing approve/reject/request changes | Available only on `/api/admin/listings/:listingId/review` | `PATCH /api/support/listings/:listingId/review`; exceptional cases escalate to SITE_ADMIN |
| Auction review queue/detail | Mainly `/api/admin/auctions` | SUPPORT_TEAM operational queue/detail |
| Auction cancellation | SITE_ADMIN-only | Remains `/api/admin/auctions/:auctionId/cancel` and must not be used through Support |
| Order list/detail/follow-up | Primarily `/api/admin/orders` | Support operational list/detail/notes; `/api/admin/orders` remains oversight |
| Dispute list/detail/investigation | Primarily `/api/admin/disputes` | Support investigation/list/detail/notes/evidence; `/api/admin/disputes/:disputeId/resolve` remains exclusive to SITE_ADMIN |
| Wallet/SPX/escrow/refunds | SITE_ADMIN | No change; remain exclusively under `/api/admin` financial routes |

## Site administration

Every `/api/admin` endpoint, including categories, requires an active `SITE_ADMIN` account. Bootstrap an existing active user out of band by setting `SITE_ADMIN_EMAIL` and running `npm run grant:site-admin`. The API does not grant this role.

Available route groups:

- `GET /api/admin/dashboard`
- `GET /api/admin/users`, `GET /api/admin/users/:userId`, `PATCH /api/admin/users/:userId/status`
- `GET /api/admin/companies`, `GET /api/admin/companies/:companyId`, `PATCH /api/admin/companies/:companyId/verification`
- `GET /api/admin/listings`, `GET /api/admin/listings/:listingId` — SITE_ADMIN oversight views. Listing approval/rejection is handled by SUPPORT_TEAM review routes or final exceptional review by a dedicated admin workflow.
- `GET /api/admin/auctions`, `POST /api/admin/auctions/:auctionId/cancel`
- `GET /api/admin/orders`, `GET /api/admin/orders/:orderId`
- `GET /api/admin/disputes`, `POST /api/admin/disputes/:disputeId/resolve`
- `GET /api/admin/wallets`, `GET /api/admin/wallet-transactions`
- `GET /api/admin/audit-logs`, `GET /api/admin/notifications`, `PATCH /api/admin/notifications/:notificationId/read`
- `GET /api/admin/inspections`, `PATCH /api/admin/inspections/:inspectionId/assign`, `PATCH /api/admin/inspections/:inspectionId/report`
- Existing category CRUD routes under `/api/admin/categories`

The dedicated platform company must be an existing company not used for marketplace activity. Configure its UUID as `PLATFORM_COMPANY_ID`, then run `npm run configure:platform-company`. This provisions its wallet and marks it as the platform account. The setting is required for auction deposits, inspection fees, escrow, and successful wallet settlement; those money-moving operations fail closed when it is missing or invalid. Do not use a normal buyer or seller company as the platform account.

## User notifications

All routes require an Access Token and are scoped to the authenticated user. They are available under both `/api/notifications` and `/api/v1/notifications`.

| Method | Path | Behavior |
|---|---|---|
| `GET` | `/api/notifications?page=1&limit=20&unreadOnly=true` | Paginated feed with unread count; `unread` is a supported alias |
| `GET` | `/api/notifications/unread-count` | Current user's unread count |
| `PATCH` | `/api/notifications/:notificationId/read` | Mark one owned notification read |
| `PATCH` | `/api/notifications/read-all` | Mark all current user's unread notifications read |
| `DELETE` | `/api/notifications/:notificationId` | Soft-delete one owned notification |

`page` must be positive, `limit` must be from 1 to 100, and either unread filter accepts only `true` or `false`. The filters cannot be combined. Requests for another user's or previously deleted notification return 404. See [NOTIFICATION_EVENTS.md](./docs/NOTIFICATION_EVENTS.md) for event and privacy details.

## Local mock payment mode

For development only, set `NODE_ENV=development` and `PAYMENT_MODE=MOCK`. Create a normal coin purchase, then post `{ "outcome": "success" }` or `{ "outcome": "failure" }` to `/api/mock-payments/:purchaseId` with the same user's Access Token. The endpoint is not mounted outside that exact development configuration and never accepts a wallet amount. See [PAYMOB.md](./PAYMOB.md#local-mock-wallet-purchase-mode). Mocking validates local wallet lifecycle behavior only; it does not validate Paymob.

## Operational notes

- The server applies a global limit of 100 requests per 15 minutes. Unmatched URLs return `404` with `{ "success": false, "message": "Page not found" }`.
- Paymob Test Mode has not been verified with a real Sandbox transaction. See [PAYMOB.md](./PAYMOB.md) for the remaining provider-side checks.

## Routes and methods

```text
GET    http://localhost:3000/api/health
POST   http://localhost:3000/api/auth/register
POST   http://localhost:3000/api/auth/login
POST   http://localhost:3000/api/auth/logout
GET    http://localhost:3000/api/auth/refresh-token
GET    http://localhost:3000/api/auth/verify-email?token={token}
GET    http://localhost:3000/api/auth/me
POST   http://localhost:3000/api/auth/forget-password
POST   http://localhost:3000/api/auth/reset-password?token={token}
POST   http://localhost:3000/api/invitations/
POST   http://localhost:3000/api/invitations/resend
POST   http://localhost:3000/api/invitations/accept?token={token}
POST   http://localhost:3000/api/invitations/complete
GET    http://localhost:3000/api/listings/categories
POST   http://localhost:3000/api/listings/
PATCH  http://localhost:3000/api/listings/:listingId
DELETE http://localhost:3000/api/listings/:listingId
POST   http://localhost:3000/api/purchase-requests/
PATCH  http://localhost:3000/api/purchase-requests/:requestId/approve
PATCH  http://localhost:3000/api/purchase-requests/:requestId/cancel
POST   http://localhost:3000/api/auth/company-verification/documents
GET    http://localhost:3000/api/auth/company-verification/me
POST   http://localhost:3000/api/auctions/
GET    http://localhost:3000/api/auctions
GET    http://localhost:3000/api/auctions/:auctionId
GET    http://localhost:3000/api/auctions/:auctionId/bids
POST   http://localhost:3000/api/auctions/:auctionId/participants
POST   http://localhost:3000/api/auctions/:auctionId/bids
POST   http://localhost:3000/api/auctions/:auctionId/inspections
POST   http://localhost:3000/api/auctions/:auctionId/pay
GET    http://localhost:3000/api/orders
GET    http://localhost:3000/api/orders/:orderId
POST   http://localhost:3000/api/orders/:orderId/disputes
POST   http://localhost:3000/api/coin-purchases
GET    http://localhost:3000/api/coin-purchases/:id
POST   http://localhost:3000/api/payments/paymob/webhook (Paymob HMAC)
POST   http://localhost:3000/api/mock-payments/:purchaseId (development MOCK only)
GET    http://localhost:3000/api/support/tickets
POST   http://localhost:3000/api/support/tickets
GET    http://localhost:3000/api/support/tickets/manage
GET    http://localhost:3000/api/support/listings
GET    http://localhost:3000/api/support/auctions
GET    http://localhost:3000/api/support/orders
GET    http://localhost:3000/api/support/disputes
GET    http://localhost:3000/api/support/reports
GET    http://localhost:3000/api/admin/dashboard (SITE_ADMIN; see route groups above)
```
