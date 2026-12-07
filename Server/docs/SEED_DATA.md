# Development seed data

`npm run seed` prepares repeatable local fixtures for the marketplace and dashboard. It runs as an upsert-based seed: it creates or updates the named accounts, companies, categories, documents, wallets, and listings without deleting unrelated records.

## Safety and execution

From `Server`:

```powershell
npm run seed
```

`npm run seed` is registered in `package.json`, and `prisma7.config.ts` points Prisma's seed command at `prisma/seed.js`.

The seed connects to the database configured in `Server/.env`, so review the host before running it. It never resets tables, deletes records, clears balances, or prints database credentials. Re-running it is safe: accounts, companies, categories, and listings are looked up by stable unique fields before they are created.

## Accounts and companies

All documented accounts use the password in [SEED_CREDENTIALS.md](./SEED_CREDENTIALS.md). Companies are prepared as:

- `BIKIA Test Company` — verified seller company that owns the six published listings.
- `Bikia Platform` — verified platform company for the site admin; it has a zero-balance wallet.
- `Support Operations` — verified company for the Support account.
- `Seed Buyer A`, `Seed Buyer B`, `Seed Buyer C` — verified buyer companies; each has a zero-balance wallet and one buyer account.
- `Pending Verification` — company with both verification document types in `PENDING`.
- `Rejected Verification` — company with both verification document types in `REJECTED`.
- `Unverified Company` — company with `NOT_SUBMITTED` verification and no documents.

The legacy fixture `owner.test@example.com` remains in `BIKIA Test Company` so existing local logins keep seeing the seeded listings.

## Requested auction fixtures

The seed also uses the existing `eslamnajm577@gmail.com` account and its company as seller; it does not change that user's profile or credentials. It creates two active auctions:

- The first ends five minutes after the seed finishes and has one qualifying bid from `bca26945@gmail.com`. Its paid participation deposit is debited from that buyer company's wallet and locked in the platform wallet. The seed fails explicitly if the account/company is not eligible or the wallet cannot cover the deposit. The auction lifecycle worker selects the highest qualifying bid when the auction ends.
- The second ends ten minutes after the seed finishes and has no bids or pre-paid deposit, so a buyer can join and bid normally. A company cannot bid on its own auction.

The seed creates these fixtures only when both existing accounts are active, their companies are verified, and their companies differ. It refuses to overwrite either fixture after non-seed bids or lifecycle activity have been recorded. Since the winner's deposit affects a real wallet, review `Server/.env` and the target database before running `npm run seed`.

## Categories and listings

The seed creates eight allowed categories: Metals, Plastics, Paper & Cardboard, Glass, Leather, Wood, Industrial Equipment, and Others.

It keeps six published fixed-price listings under `BIKIA Test Company`:

| Listing | Category | Type | Unit | Available |
|---|---|---|---|---|
| Industrial Steel Scrap | Metals | FIXED | kg | 5000 |
| Recycled Plastic Granules | Plastics | DYNAMIC | kg | 2500 |
| Used Cardboard and Paper Waste | Paper & Cardboard | FIXED | kg | 3000 |
| Industrial Glass Waste | Glass | DYNAMIC | kg | 1500 |
| Reclaimed Wooden Pallets | Wood | FIXED | piece | 200 |
| Second-Hand Industrial Machinery | Industrial Equipment | DYNAMIC | piece | 5 |

Every listing is created with `status: PUBLISHED`, `salesMethod: FIXED_PRICE`, a `publishedAt` timestamp, a primary image, specifications, and stock quantities. Existing listings keep their original `publishedAt` value on repeat runs.

The seed also backfills `publishedAt` for any published listing that is missing it, including listings created through the application, so all published listings appear in the marketplace and dashboard.

## Verification and wallets

- Pending and rejected fixtures receive both `COMMERCIAL_REGISTRATION` and `TAX_REGISTRATION` documents with the matching status. Document URLs use `example.invalid`; they are not Cloudinary uploads.
- The platform company and the three buyer companies receive a wallet only if one is missing. Wallets start at zero and the seed does not create ledger transactions or balances.
