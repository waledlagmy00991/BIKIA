# Development seed credentials

These are predictable, fictional credentials for the BIKIA development seed only. They are not production credentials. Do not reuse this password outside a development database.

**Password for every documented account below:** `BikiaLocalTest!2026`

| Email | Role | Company |
|---|---|---|
| `site-admin@bikia.test` | `SITE_ADMIN` | Bikia Platform |
| `support@bikia.test` | `SUPPORT_TEAM` | Support Operations |
| `seller-owner@bikia.test` | `OWNER` | BIKIA Test Company |
| `seller@bikia.test` | `SELLER` | BIKIA Test Company |
| `company-admin@bikia.test` | `ADMIN` | BIKIA Test Company |
| `buyer-a@bikia.test` | `BUYER` | Seed Buyer A |
| `buyer-b@bikia.test` | `BUYER` | Seed Buyer B |
| `buyer-c@bikia.test` | `BUYER` | Seed Buyer C |
| `pending-owner@bikia.test` | `OWNER` | Pending Verification |
| `rejected-owner@bikia.test` | `OWNER` | Rejected Verification |
| `unverified-owner@bikia.test` | `OWNER` | Unverified Company |

The legacy fixture `owner.test@example.com` (company `BIKIA Test Company`) keeps the password `OwnerTest123!` so existing local sessions keep working. It belongs to the same company that owns the seeded listings, so both `owner.test@example.com` and `seller-owner@bikia.test` see the six published listings in the dashboard.

The seed hashes every password with the backend's `hashPassword` implementation and assigns each account exactly one role.
