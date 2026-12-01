# Development seed credentials

These are predictable, fictional credentials for the local BIKIA development seed only. They are not production credentials. Do not reuse this password outside a local development database.

**Password for every account below:** `BikiaLocalTest!2026`

| Email | Role | Company |
|---|---|---|
| `site-admin@bikia.test` | `SITE_ADMIN` | Platform |
| `support@bikia.test` | `SUPPORT_TEAM` | Support Operations |
| `seller-owner@bikia.test` | `OWNER` | Seed Seller Materials |
| `seller@bikia.test` | `SELLER` | Seed Seller Materials |
| `company-admin@bikia.test` | `ADMIN` | Seed Seller Materials |
| `buyer-a@bikia.test` | `BUYER` | Seed Buyer A |
| `buyer-b@bikia.test` | `BUYER` | Seed Buyer B |
| `buyer-c@bikia.test` | `BUYER` | Seed Buyer C, low SPX balance |
| `pending-owner@bikia.test` | `OWNER` | Pending Verification |
| `rejected-owner@bikia.test` | `OWNER` | Rejected Verification |
| `unverified-owner@bikia.test` | `OWNER` | Unverified, not yet submitted |

The seed hashes the password using the backend's `hashPassword` implementation. It maintains the password and single assigned role for these explicitly named fixture accounts on each run.
