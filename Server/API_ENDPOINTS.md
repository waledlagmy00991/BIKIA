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

For endpoints using the `refreshToken` cookie, make browser requests with credentials enabled (for example, `credentials: "include"` in `fetch`). The server enables credentialed CORS for the origin configured by `CLIENT_URL`.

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
| `POST` | `http://localhost:3000/api/listings/` | Access Token; `SELLER`, `ADMIN`, or `OWNER` |
| `PATCH` | `http://localhost:3000/api/listings/:listingId` | Access Token; `SELLER`, `ADMIN`, or `OWNER` |
| `DELETE` | `http://localhost:3000/api/listings/:listingId` | Access Token; `SELLER`, `ADMIN`, or `OWNER` |

Replace `:listingId` with the listing UUID.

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

### Company verification

| Method | Full URL | Intended authentication |
|---|---|---|
| `POST` | `http://localhost:3000/api/company-verification/documents` | Company owner |
| `GET` | `http://localhost:3000/api/company-verification/me` | Company owner |

Upload documents as `multipart/form-data` with file fields `commercialRegistration` and `taxRegistration` (PDF, JPEG, PNG, or WebP; up to 5 MB each).

**Implementation issue:** these routes currently do not attach the access-token middleware, while their controllers expect authenticated user data. As written, the controller returns an authentication error. The verification-status query also references a relation name that does not match the Prisma schema. These endpoints need a server fix before frontend integration.

## Defined but not mounted

The auction router defines an endpoint, but `app.js` does not mount that router. Therefore this is **not currently available**:

| Method | Would-be full URL | Status |
|---|---|---|
| `POST` | `http://localhost:3000/api/auctions/` | Inactive; auction router is not mounted |

## Other implementation notes

- The invitation email currently generates an `/api/invitations/accept-invitation` link, but the active route is `/api/invitations/accept`.
- The reset-password API accepts `POST`; the frontend should submit the token from the reset link to that endpoint.
- Listing creation and update currently have service-level implementation issues that may cause requests to fail even when the request format is valid.
- The server applies a global limit of 100 requests per 15 minutes. Unmatched URLs return `404` with `{ "success": false, "message": "Page not found" }`.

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
POST   http://localhost:3000/api/listings/
PATCH  http://localhost:3000/api/listings/:listingId
DELETE http://localhost:3000/api/listings/:listingId
POST   http://localhost:3000/api/purchase-requests/
PATCH  http://localhost:3000/api/purchase-requests/:requestId/approve
PATCH  http://localhost:3000/api/purchase-requests/:requestId/cancel
POST   http://localhost:3000/api/company-verification/documents
GET    http://localhost:3000/api/company-verification/me
POST   http://localhost:3000/api/auctions/ (غير مفعّل)
```
