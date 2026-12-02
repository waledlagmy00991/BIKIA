# Development seed data

The backend's existing `npm run seed` command prepares repeatable local fixtures for Postman. It uses the project password hasher and the listing, auction, wallet-ledger, and purchase-request services where those services can create valid state.

## Safety and execution

From `Server`:

```powershell
$env:NODE_ENV = "development"
npm run seed
```

The seed requires `NODE_ENV=development` or `NODE_ENV=test` and only connects to a local database host (`localhost`, loopback, `db`, `postgres`, or `host.docker.internal`). It refuses production and unspecified environments. It never resets tables, deletes records, clears wallet balances, or prints database credentials. It can be run repeatedly; fixture records use stable identifiers, unique emails, unique event keys, or a lookup on their business relationship.

The seed does not edit `.env`. If there is no existing platform company and no `PLATFORM_COMPANY_ID`, it creates the platform company with ID `00000000-0000-4000-8000-000000000001` and sets that value for the current seed process. Add that ID to the local `.env` as `PLATFORM_COMPANY_ID` before starting the API. If an existing platform company or a conflicting configured ID is found, the seed reuses the matching platform account or stops without reassigning it. It also stops if a configured platform ID belongs to an ordinary company or if multiple platform companies exist.

`npm run seed` is already registered in `package.json`, and `prisma7.config.ts` already points Prisma's seed command at this file.

## Accounts and company states

All seed user passwords are development-only and documented in [SEED_CREDENTIALS.md](./SEED_CREDENTIALS.md). Accounts are active and assigned exactly one of the requested roles. The Site Admin belongs to the dedicated platform company; Support uses the normal `User`/`SUPPORT_TEAM` role used by the current routes.

Companies are prepared as:

- One verified seller company.
- Three verified buyer companies.
- One pending-verification company with both required document types in `PENDING`.
- One rejected-verification company with both required document types in `REJECTED`.
- One unverified (`NOT_SUBMITTED`) company with its own owner account and no verification documents.
- One unverified Support operations company.
- One platform company with a zero-initialized escrow wallet.

The verification document URLs are `example.invalid` development fixtures; they are not Cloudinary uploads or real documents. Verified fixture companies have both required document types marked `APPROVED`. The seed does not configure Cloudinary.

## Categories, listings, and purchase requests

The seed creates or reuses four allowed categories: Metals, Plastics, Paper and Cardboard, and Industrial Equipment.

Listings are created through `createListingService`, which starts them in `PENDING_AI_REVIEW`. Public fixtures are then approved through the existing Site Admin `reviewListing` service, retaining review history and audit records. Listings include:

- Fixed-price listings at different prices, including one for an immediately testable approved purchase.
- A fixed-price listing with a pending buyer request.
- A dynamic listing with 500 kg available and a 50 kg minimum. Two different verified buyers have approved, unpaid requests for 300 kg and 250 kg; approval does not reserve inventory.
- Large-quantity, limited-quantity, and minimum-order dynamic listings.
- An upcoming fixed-lot auction, created through `createAuctionService` and published through the review service. Two verified buyer companies join through `joinAuction`; the existing service creates their deposits and ledger entries.
- A manual-review listing and auction fixture for Support queues.

The manual-review fixtures are inserted as `PENDING_MANUAL_REVIEW` with an `AI/FLAGGED` review record because the current repository has no implemented AI escalation worker that creates this state. These fixtures test the Support routes; they do not prove that AI escalation works.

Purchase requests are created through the existing request and approval services. A pending request remains available for seller-approval testing. Approved requests create related `AWAITING_PAYMENT` Orders with the real 72-hour payment deadline. No fixed-price request is marked paid by the seed.

The current approval service permits only one approved request for a `FIXED` listing, so the seed deliberately does not create multiple approved competing fixed-lot requests. The dynamic competition scenario covers competing payments without violating inventory rules.

## Wallet and financial data

Buyer wallets are created only if missing. Starting SPX balances are credited using the existing wallet-ledger helper and stable idempotency keys; each credit has a matching `ADMIN_CREDIT` transaction attributed to the Site Admin. Re-running the seed does not add another credit or reset any balance. Buyer C receives a small starting balance for insufficient-funds testing. The platform wallet is initialized at zero and is never treated as revenue.

The seed does not fabricate paid Orders, escrow locks, refunds, settlements, disputes, or completed auctions. A dispute requires a financially valid order, and seeding one by direct database writes would violate the financial invariants.

Before adding paid fixed-price fixtures, the current payment service and Prisma enum need reconciliation: `payPurchaseOrder` writes wallet transaction type `FIXED_PRICE_PAYMENT`, but `WalletTransactionType` in `schema.prisma` does not currently define that enum member. This seed intentionally does not alter financial workflows or bypass the service.

## Support and notifications

An open Support ticket includes a public reply and an internal-only message so user and Support views can be tested. An open listing report and an internal investigation note are also prepared. The seed includes a small number of user-owned notifications with both read and unread states. Stable record IDs and unique `(userId, eventKey)` keys prevent duplicates.

No dispute or paid-order workflow is represented because the current database state cannot safely support one without a successful payment path.

## Repeat runs and preserved data

The seed maintains its named fixture accounts, company verification fixtures, and categories. It creates related resources only when absent and does not roll back lifecycle actions on existing fixtures: for example, it does not reopen a resolved ticket, reapprove a cancelled request, restore consumed listing inventory, rejoin an auction, or reset a changed wallet balance. If a fixture has been used up, use a fresh local database only after backing it up and deciding explicitly which development data may be removed; the seed performs no reset operation itself.
