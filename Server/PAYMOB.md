# Paymob SPX checkout (Test Mode)

## Configuration

Copy the placeholders from `.env.example` into the server environment. Do not copy previously shared credentials; generate fresh Test Mode credentials in the Paymob dashboard.

- `PAYMOB_BASE_URL`: API origin; defaults in the example to `https://accept.paymob.com`.
- `PAYMOB_SECRET_KEY`: server-to-server Intention API key.
- `PAYMOB_PUBLIC_KEY`: public key used only to build the hosted checkout URL.
- `PAYMOB_HMAC_SECRET`: secret used to authenticate transaction callbacks.
- `PAYMOB_CARD_INTEGRATION_ID`: the EGP Card integration ID; the current configured value is `6081714` and must be confirmed in the Test dashboard.
- `PAYMOB_NOTIFICATION_URL`: public callback URL ending in `/api/payments/paymob/webhook`.
- `PAYMOB_REDIRECTION_URL`: optional browser return URL after checkout.

The code had a checkout URL mismatch: it used `https://accept.paymob.com/unifiedcheckout/`, while Paymob's current Egypt Unified Checkout example uses `https://eg.checkout.paymob.com/` with `publicKey` and `clientSecret` query parameters. The server now uses that documented host and path. This mismatch is a code issue worth fixing, but Paymob's public documentation does not map `AUTHENTICATION_NOT_SUPPORTED` to this URL or establish it as the sole cause. The current Intention API reference confirms `amount` is in cents, `payment_methods` takes integration IDs, and the integration's Test/Live mode must match the secret key.

The server accepts Test Mode keys in both the current regional format (`egy_sk_test_`, `egy_pk_test_`) and the unregionalized `sk_test_`, `pk_test_` format. Live keys are rejected. `.env.example` contains placeholders only; use freshly generated Test credentials and rotate any credentials that were previously placed in example files or logs.

The configured integration ID is not verified by intention creation alone. In the Paymob dashboard, switch to **Test**, then confirm that `6081714` is the enabled EGP Card integration for ordinary customer-initiated payments, tied to these keys—not a Live, MOTO, verification, or Auth/Cap integration. Paymob's current card-method documentation describes Normal 3DS for customer authentication. The `AUTHENTICATION_NOT_SUPPORTED` error is not defined in the current public API reference, so if it persists with the corrected checkout URL and official test card, inspect the declined transaction's integration and authentication/acquirer details in the dashboard and contact Paymob support. The exact cause cannot be established from backend code alone.

Configure the `notification_url` in the intention request to the deployed HTTPS callback URL. The callback is unauthenticated by user token and is accepted only after SHA-512 HMAC verification using [Paymob's documented transaction callback field order](https://developers.paymob.com/paymob-docs/developers/webhook-callbacks-and-hmac/hmac/hmac-transaction-callback). The Intention API request/response format follows Paymob's [Create Intention reference](https://developers.paymob.com/paymob-docs/developers/intention-apis/create-intention); checkout construction follows the current [Paymob Unified Checkout example](https://developers.paymob.com/paymob-docs/checkout-experiences/affordability-widget).

## Required platform wallet configuration

The Server now uses one existing dedicated Company and Wallet as the internal platform account for auction deposits, inspection fees, escrow, and payment settlement checks. Set `PLATFORM_COMPANY_ID` to the UUID of an unused company, then run `npm run configure:platform-company`. The script refuses companies with marketplace activity, ordinary members, or previously used wallet funds. Do not select a buyer or seller company.

The configured company is marked `isPlatformAccount=true` and receives a zero-balance wallet if needed. Create the platform account's membership, if any, with a `SITE_ADMIN`-only user. Normal marketplace and purchase operations reject the platform company. Runtime wallet operations fail closed if the ID, marker, wallet, or membership configuration is invalid. The same setup is needed for a successful mock purchase because mock settlement reuses the normal atomic wallet-credit path.

To provision an administrator, set `SITE_ADMIN_EMAIL` to an existing active user's email and run `npm run grant:site-admin`. This is an out-of-band setup command, not an API operation.

## API

Create a checkout:

```http
POST /api/coin-purchases
Authorization: Bearer <accessToken>
Content-Type: application/json

{ "amountEgp": "250.00" }
```

Only active company members with `OWNER`, `ADMIN`, `BUYER`, or `SELLER` roles can purchase. The allowed range is EGP 10.00–100000.00. The backend converts to piasters and creates the equal SPX amount; a client-provided `companyId` or SPX value is not accepted.

The response contains the `id`, `status`, amounts, and `checkoutUrl`. The frontend should redirect the customer to that URL. Poll `GET /api/coin-purchases/:id` for status; a browser redirect is not evidence of payment.

## Wallet credit and retries

Only a signed, non-pending, successful EGP transaction with the configured integration, matching provider order, and HMAC-signed `amount_cents` equal to the stored purchase amount can credit the company wallet. The callback does not depend on an unsigned `paid_amount_cents` field. Purchase status, wallet increment, and `PURCHASE_CREDIT` ledger entry commit in one Prisma transaction. A unique provider transaction reference and ledger idempotency key prevent duplicate credits. The wallet is created on first successful payment and is shared by the company. Settlement also validates that `PLATFORM_COMPANY_ID` resolves to the dedicated platform company and wallet; it does not transfer purchase proceeds to that account.

Failed callbacks mark the purchase `FAILED` without crediting the wallet. A customer needing another attempt should create a new purchase. Auction participation deposits, inspection fees, and buyer payments use the company's existing SPX wallet and a separate locked balance on the platform wallet for escrow. Orders are created only after the winning bid is paid; escrow is released after 14 days unless a participant opens a dispute. A SITE_ADMIN can release disputed escrow to the seller or refund the buyer. No platform fees are charged.

## Test procedures

Run local mocked payment tests:

```powershell
npm test
npx prisma format
npx prisma validate
npx prisma generate
```

For a real Sandbox checkout:

1. Use freshly generated regional Test Mode keys and confirm the integration ID is the enabled **Test / EGP / Card / Normal 3DS** integration shown in the dashboard.
2. Create a purchase and redirect to the returned checkout URL. Use one of Paymob's published [Test Credentials](https://developers.paymob.com/paymob-docs/developers/test-credentials) exactly as documented; do not use a real card.
3. Complete any authentication step presented by the sandbox. Confirm the final status in the Paymob Test dashboard and allow the signed webhook to update the purchase.
4. If declined, inspect the transaction's integration ID, mode, payment type, and authentication/acquirer response in the dashboard. Share the Paymob transaction ID (not card data or secrets) with Paymob support if the authentication error remains.

The implementation was not tested against a live Paymob Sandbox transaction in this change. Local mocked tests do not establish that the account's integration ID is valid or that a sandbox card succeeds.

The test suite signs fixture callbacks with a test-only HMAC key and checks successful, failed, invalid-signature, wrong-currency, wrong-amount, duplicate, and concurrent duplicate deliveries. These tests do not contact Paymob or prove that the merchant account accepts integration `6081714`.

## Local mock wallet-purchase mode

To exercise purchase creation, status changes, wallet crediting, and the ledger without contacting Paymob, first provision the platform company above, then set these values in the local server environment:

```env
NODE_ENV=development
PAYMENT_MODE=MOCK
```

Restart the server, then create a purchase using the normal authenticated `POST /api/coin-purchases` endpoint. In mock mode it records `paymentProvider: MOCK`, skips Paymob, and returns a `mockPaymentUrl`. Confirm the outcome by sending an authenticated request as the same purchasing user:

```http
POST /api/mock-payments/<purchase-id>
Authorization: Bearer <accessToken>
Content-Type: application/json

{ "outcome": "success" }
```

Set `outcome` to `failure` to test a failed purchase. Repeating the same outcome is idempotent and reports a duplicate without repeating a wallet credit. A purchase can only be settled once; create another purchase to test a different outcome. The endpoint accepts no amount and credits only the purchase's stored SPX amount.

The route is mounted only when `NODE_ENV=development` and `PAYMENT_MODE=MOCK`; both the route and service fail closed otherwise. The confirmation must be made by the user who created the purchase. Do not set these values in production. Mock payments are local test fixtures only: they do not call Paymob, exercise authentication or acquirer processing, validate a Paymob integration ID, test HMAC callbacks, or demonstrate that Sandbox card payments work. Set `PAYMENT_MODE=PAYMOB` to use the normal Paymob path.

## Moving to production

Use separate production keys, HMAC secret, and production-enabled integration ID in the deployment secret manager. Confirm the production currency, card method, notification URL, and merchant dashboard settings before switching. Require HTTPS for the callback, deploy keys atomically, and perform a low-value authorized production transaction only after explicit business approval. Never commit credentials or mix Test and Live keys/integration IDs.
