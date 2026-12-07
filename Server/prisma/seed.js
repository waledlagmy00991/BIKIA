import { prisma } from "../src/config/db.js";
import bcryptjs from "bcryptjs";
import { calculateBidIncrement, calculateDeposit } from "../src/features/auction/auction.service.js";

/**
 * Full-project test seed (idempotent: every row has a deterministic id, so you can re-run it safely).
 * Run:  node prisma/seed.js
 * Password for all @bikia.test accounts: BikiaLocalTest!2026   (owner.test@example.com: OwnerTest123!)
 */

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const NOW = Date.now();
const ago = (ms) => new Date(NOW - ms);
const ahead = (ms) => new Date(NOW + ms);

// Entity groups -> deterministic UUIDs
const G = {
    listing: 1, media: 2, auction: 3, bid: 4, deposit: 5, wtx: 6, coin: 7, pr: 8, order: 9,
    dispute: 10, evidence: 11, inspection: 12, ticket: 13, ticketMsg: 14, report: 15, note: 16,
    audit: 17, adminNotif: 18, userNotif: 19, invitation: 20, address: 21, listingDoc: 22,
    review: 23, history: 24,
};
const uid = (g, n) => `${String(g).padStart(8, "0")}-0000-4000-8000-${String(n).padStart(12, "0")}`;
const put = (model, id, data) =>
    prisma[model].upsert({ where: { id }, update: data, create: { id, ...data } });

const IMG = {
    metal: "https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?w=800",
    plastic: "https://images.unsplash.com/photo-1567095761054-7a02e69e5c43?w=800",
    paper: "https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?w=800",
    glass: "https://images.unsplash.com/photo-1513475382585-d06e58bcb0e0?w=800",
    wood: "https://images.unsplash.com/photo-1513467655676-561b7d489a88?w=800",
    machine: "https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=800",
};

const orderTimes = (status, shipping) => {
    const t = { paidAt: null, shippedAt: null, deliveredAt: null, escrowReleaseAt: null, completedAt: null, refundedAt: null };
    if (status === "AWAITING_PAYMENT" || status === "CANCELLED") return t;
    t.paidAt = ago(10 * DAY);
    if (["SHIPPED", "DELIVERED"].includes(shipping)) t.shippedAt = ago(8 * DAY);
    if (shipping === "DELIVERED") t.deliveredAt = ago(6 * DAY);
    if (status === "ESCROW") t.escrowReleaseAt = ahead(3 * DAY);
    if (status === "COMPLETED") { t.escrowReleaseAt = ago(3 * DAY); t.completedAt = ago(3 * DAY); }
    if (status === "REFUNDED") t.refundedAt = ago(2 * DAY);
    return t;
};

const main = async () => {
    const passwordHash = await bcryptjs.hash("BikiaLocalTest!2026", 10);
    const ownerHash = await bcryptjs.hash("OwnerTest123!", 10);

    // ───────────────────────── Roles ─────────────────────────
    const roles = {};
    for (const name of ["OWNER", "ADMIN", "BUYER", "SELLER", "SITE_ADMIN", "SUPPORT_TEAM"]) {
        roles[name] = await prisma.role.upsert({ where: { name }, update: {}, create: { name } });
    }

    // ───────────────────────── Companies ─────────────────────────
    const companyDefs = {
        main: { name: "BIKIA Test Company", email: "rescue.test@example.com", phone: "201000000002", city: "Assiut", verificationStatus: "VERIFIED", status: "verified" },
        platform: { name: "Bikia Platform", email: "platform@bikia.test", phone: "201099000010", verificationStatus: "VERIFIED", status: "verified", isPlatformAccount: true },
        support: { name: "Support Operations", email: "support-company@bikia.test", phone: "201099000020", verificationStatus: "VERIFIED", status: "verified" },
        buyerA: { name: "Seed Buyer A", email: "buyer-a-company@bikia.test", phone: "201099000030", verificationStatus: "VERIFIED", status: "verified" },
        buyerB: { name: "Seed Buyer B", email: "buyer-b-company@bikia.test", phone: "201099000031", verificationStatus: "VERIFIED", status: "verified" },
        buyerC: { name: "Seed Buyer C", email: "buyer-c-company@bikia.test", phone: "201099000032", verificationStatus: "VERIFIED", status: "verified" },
        pending: { name: "Pending Verification", email: "pending-company@bikia.test", phone: "201099000040", verificationStatus: "PENDING", status: "pending" },
        rejected: { name: "Rejected Verification", email: "rejected-company@bikia.test", phone: "201099000050", verificationStatus: "REJECTED", status: "rejected" },
        unverified: { name: "Unverified Company", email: "unverified-company@bikia.test", phone: "201099000060", verificationStatus: "NOT_SUBMITTED", status: "unverified" },
        // new
        delta: { name: "Delta Metals Co.", email: "delta-metals@bikia.test", phone: "201088000001", city: "Cairo", street: "10th of Ramadan Industrial Zone", verificationStatus: "VERIFIED", status: "verified", description: "Large scrap-metal trader (seller)." },
        nile: { name: "Nile Plastics", email: "nile-plastics@bikia.test", phone: "201088000002", city: "Alexandria", street: "Borg El Arab Industrial City", verificationStatus: "VERIFIED", status: "verified", description: "Plastics & paper recycler (seller)." },
        buyerD: { name: "Seed Buyer D (Low Balance)", email: "buyer-d-company@bikia.test", phone: "201088000003", city: "Giza", verificationStatus: "VERIFIED", status: "verified" },
        buyerE: { name: "Seed Buyer E (Empty Wallet)", email: "buyer-e-company@bikia.test", phone: "201088000004", city: "Mansoura", verificationStatus: "VERIFIED", status: "verified" },
        expired: { name: "Expired Docs Co.", email: "expired-docs@bikia.test", phone: "201088000005", city: "Suez", verificationStatus: "VERIFIED", status: "verified" },
    };

    const C = {};
    for (const [key, d] of Object.entries(companyDefs)) {
        const data = {
            name: d.name, phone: d.phone, country: "Egypt", city: d.city ?? "Assiut",
            street: d.street ?? "Seed Street", description: d.description ?? null,
            verificationStatus: d.verificationStatus ?? "NOT_SUBMITTED", status: d.status ?? "unverified",
            isPlatformAccount: d.isPlatformAccount ?? false,
        };
        C[key] = await prisma.company.upsert({ where: { email: d.email }, update: data, create: { email: d.email, ...data } });
    }

    // ───────────────────────── Users ─────────────────────────
    const userDefs = [
        { key: "owner", email: "owner.test@example.com", name: "BIKIA Test Owner", phone: "201000000001", company: "main", roles: ["OWNER"], password: ownerHash },
        { key: "sellerOwner", email: "seller-owner@bikia.test", name: "Seed Seller Owner", phone: "201099000001", company: "main", roles: ["OWNER"] },
        { key: "seller", email: "seller@bikia.test", name: "Seed Seller", phone: "201099000002", company: "main", roles: ["SELLER"] },
        { key: "companyAdmin", email: "company-admin@bikia.test", name: "Seed Company Admin", phone: "201099000003", company: "main", roles: ["ADMIN"] },
        { key: "siteAdmin", email: "site-admin@bikia.test", name: "Seed Site Admin", phone: "201099000011", company: "platform", roles: ["SITE_ADMIN"] },
        { key: "support", email: "support@bikia.test", name: "Seed Support", phone: "201099000021", company: "support", roles: ["SUPPORT_TEAM"] },
        { key: "support2", email: "support2@bikia.test", name: "Seed Support 2", phone: "201088100001", company: "support", roles: ["SUPPORT_TEAM"] },
        { key: "buyerA", email: "buyer-a@bikia.test", name: "Seed Buyer A", phone: "2010990000301", company: "buyerA", roles: ["BUYER"] },
        { key: "buyerB", email: "buyer-b@bikia.test", name: "Seed Buyer B", phone: "2010990000311", company: "buyerB", roles: ["BUYER"] },
        { key: "buyerC", email: "buyer-c@bikia.test", name: "Seed Buyer C", phone: "2010990000321", company: "buyerC", roles: ["BUYER"] },
        { key: "pendingOwner", email: "pending-owner@bikia.test", name: "Seed Pending Owner", phone: "201099000041", company: "pending", roles: ["OWNER"] },
        { key: "rejectedOwner", email: "rejected-owner@bikia.test", name: "Seed Rejected Owner", phone: "201099000051", company: "rejected", roles: ["OWNER"] },
        { key: "unverifiedOwner", email: "unverified-owner@bikia.test", name: "Seed Unverified Owner", phone: "201099000061", company: "unverified", roles: ["OWNER"] },
        // new
        { key: "deltaOwner", email: "delta-owner@bikia.test", name: "Delta Owner", phone: "201088100002", company: "delta", roles: ["OWNER"] },
        { key: "deltaSeller", email: "delta-seller@bikia.test", name: "Delta Seller", phone: "201088100003", company: "delta", roles: ["SELLER"] },
        { key: "nileOwner", email: "nile-owner@bikia.test", name: "Nile Owner", phone: "201088100004", company: "nile", roles: ["OWNER"] },
        { key: "nileSeller", email: "nile-seller@bikia.test", name: "Nile Seller", phone: "201088100005", company: "nile", roles: ["SELLER"] },
        { key: "buyerD", email: "buyer-d@bikia.test", name: "Seed Buyer D", phone: "201088100006", company: "buyerD", roles: ["BUYER"] },
        { key: "buyerE", email: "buyer-e@bikia.test", name: "Seed Buyer E", phone: "201088100007", company: "buyerE", roles: ["BUYER"] },
        { key: "multiRole", email: "multi-role@bikia.test", name: "Multi Role User", phone: "201088100008", company: "delta", roles: ["OWNER", "SELLER", "BUYER"] },
        { key: "inactiveSeller", email: "inactive-seller@bikia.test", name: "Inactive Seller", phone: "201088100009", company: "main", roles: ["SELLER"], status: "INACTIVE" },
        { key: "pendingBuyer", email: "pending-buyer@bikia.test", name: "Pending Buyer (not activated)", phone: "201088100010", company: "main", roles: ["BUYER"], status: "PENDING" },
        { key: "expiredOwner", email: "expired-owner@bikia.test", name: "Expired Docs Owner", phone: "201088100011", company: "expired", roles: ["OWNER"] },
    ];

    const U = {};
    for (const d of userDefs) {
        const data = {
            name: d.name, phone: d.phone, password: d.password ?? passwordHash,
            status: d.status ?? "ACTIVE", companyId: C[d.company].id,
            bio: d.key === "buyerA" ? "Procurement manager at a plastics factory." : null,
            interests: d.key === "buyerA" ? "Plastics, Metals" : null,
        };
        const roleIds = d.roles.map((r) => ({ id: roles[r].id }));
        U[d.key] = await prisma.user.upsert({
            where: { email: d.email },
            update: { ...data, roles: { set: roleIds } },
            create: { email: d.email, ...data, roles: { connect: roleIds } },
        });
    }

    const requestedOwner = await prisma.user.findUnique({
        where: { email: "eslamnajm577@gmail.com" },
        include: { company: true, roles: true },
    });
    const requestedWinner = await prisma.user.findUnique({
        where: { email: "bca26945@gmail.com" },
        include: { company: true, roles: true },
    });
    if (!requestedOwner || !requestedWinner) {
        throw new Error("The requested auction owner and winner accounts must already exist.");
    }
    if (
        requestedOwner.status !== "ACTIVE" ||
        requestedOwner.company.isPlatformAccount ||
        requestedOwner.company.verificationStatus !== "VERIFIED" ||
        !requestedOwner.roles.some(({ name }) => ["OWNER", "ADMIN"].includes(name))
    ) {
        throw new Error("The requested auction owner must be an active owner/admin of a verified company.");
    }
    if (
        requestedWinner.status !== "ACTIVE" ||
        requestedWinner.company.isPlatformAccount ||
        requestedWinner.company.verificationStatus !== "VERIFIED" ||
        !requestedWinner.roles.some(({ name }) => ["BUYER", "ADMIN", "OWNER"].includes(name))
    ) {
        throw new Error("The requested winner must be an active auction participant in a verified company.");
    }
    if (requestedOwner.companyId === requestedWinner.companyId) {
        throw new Error("The requested winner cannot bid on their own company's auction.");
    }
    for (const [auctionNumber, expectedBidIds, expectedDepositIds] of [
        [18, [uid(G.bid, 1800)], [uid(G.deposit, 1800)]],
        [19, [], []],
    ]) {
        const existing = await prisma.auction.findUnique({
            where: { id: uid(G.auction, auctionNumber) },
            include: { bids: { select: { id: true } }, deposits: { select: { id: true } } },
        });
        if (
            existing &&
            (
                existing.status !== "ACTIVE" ||
                existing.listingId !== uid(G.listing, 100 + auctionNumber) ||
                existing.winnerBidId !== null ||
                existing.offeredToBidId !== null ||
                existing.bids.some(({ id }) => !expectedBidIds.includes(id)) ||
                existing.deposits.some(({ id }) => !expectedDepositIds.includes(id))
            )
        ) {
            throw new Error(`Requested auction fixture ${auctionNumber} has real activity; refusing to overwrite it.`);
        }
    }

    const BUY = Object.fromEntries(
        ["buyerA", "buyerB", "buyerC", "buyerD", "buyerE"].map((k) => [k, { c: C[k], u: U[k] }]),
    );
    BUY.requestedWinner = { c: requestedWinner.company, u: requestedWinner };

    // ───────────────────────── Support team (separate table) ─────────────────────────
    const ST = {};
    for (const [key, email, name, isActive] of [
        ["st1", "support-team-1@bikia.test", "Support Team Member 1", true],
        ["st2", "support-team-2@bikia.test", "Support Team Member 2 (disabled)", false],
    ]) {
        ST[key] = await prisma.supportTeam.upsert({
            where: { email },
            update: { name, password: passwordHash, isActive },
            create: { email, name, password: passwordHash, isActive },
        });
    }

    // ───────────────────────── Company documents ─────────────────────────
    const upsertDocs = async (companyId, status, notes, overrides = {}) => {
        for (const documentType of ["COMMERCIAL_REGISTRATION", "TAX_REGISTRATION"]) {
            const st = overrides[documentType] ?? status;
            const reviewed = st !== "PENDING";
            const data = {
                url: `https://example.invalid/${companyId}/${documentType.toLowerCase()}.pdf`,
                publicId: `seed/${companyId}/${documentType.toLowerCase()}`,
                status: st, reviewNotes: notes,
                reviewedAt: reviewed ? new Date() : null,
                reviewedByAdminId: reviewed ? U.siteAdmin.id : null,
                expiresAt: st === "EXPIRED" ? ago(5 * DAY) : null,
            };
            await prisma.companyDocument.upsert({
                where: { companyId_documentType: { companyId, documentType } },
                update: data,
                create: { companyId, documentType, ...data },
            });
        }
    };
    for (const k of ["main", "delta", "nile", "buyerA", "buyerB", "buyerC", "buyerD", "buyerE"]) {
        await upsertDocs(C[k].id, "APPROVED", "Seed fixture: approved.");
    }
    await upsertDocs(C.pending.id, "PENDING", null);
    await upsertDocs(C.rejected.id, "REJECTED", "Seed fixture: documents rejected for testing.");
    await upsertDocs(C.expired.id, "APPROVED", "Tax registration expired.", { TAX_REGISTRATION: "EXPIRED" });

    // ───────────────────────── Categories ─────────────────────────
    const getCat = async (name, { description = null, parent = null, eligibility = "ALLOWED", isActive = true } = {}) => {
        const existing = await prisma.materialCategory.findFirst({
            where: { name: { equals: name, mode: "insensitive" }, parentCategoryId: parent },
        });
        if (existing) return existing;
        return prisma.materialCategory.create({
            data: { name, description, parentCategoryId: parent, eligibility, isActive },
        });
    };
    const cat = {};
    for (const [name, description] of [
        ["Metals", "Scrap and industrial metals"],
        ["Plastics", "Recyclable plastics and polymers"],
        ["Paper & Cardboard", "Paper, cardboard, and pulp materials"],
        ["Glass", "Recyclable glass materials"],
        ["Leather", "Leather scraps and hides"],
        ["Wood", "Timber, pallets, and wood waste"],
        ["Industrial Equipment", "Reusable industrial machinery and parts"],
        ["Others", "Other allowed recyclable materials"],
    ]) cat[name] = await getCat(name, { description });

    cat.Copper = await getCat("Copper", { description: "Copper scrap & wire", parent: cat.Metals.id });
    cat.Aluminum = await getCat("Aluminum", { description: "Aluminum scrap", parent: cat.Metals.id });
    cat.Steel = await getCat("Steel", { description: "Steel & rebar scrap", parent: cat.Metals.id });
    cat.PET = await getCat("PET", { description: "PET bottles & flakes", parent: cat.Plastics.id });
    cat.HDPE = await getCat("HDPE", { description: "HDPE drums & pellets", parent: cat.Plastics.id });
    cat.Hazardous = await getCat("Hazardous Chemicals", { description: "Not allowed on the platform", eligibility: "PROHIBITED" });
    cat.Disabled = await getCat("Rubber (Disabled)", { description: "Inactive category for testing", isActive: false });

    // ───────────────────────── Wallets ─────────────────────────
    // Wallets are driven by an in-memory ledger so balances always match the transactions.
    // pending / rejected / unverified / expired companies intentionally have NO wallet.
    const wallets = {};
    for (const key of ["platform", "support", "main", "delta", "nile", "buyerA", "buyerB", "buyerC", "buyerD", "buyerE"]) {
        const w = await prisma.wallet.upsert({
            where: { companyId: C[key].id },
            update: { balance: 0, lockedBalance: 0 },
            create: { companyId: C[key].id },
        });
        wallets[C[key].id] = { id: w.id, balance: 0, locked: 0 };
    }
    let wtxSeq = 0;
    const ledger = async (companyId, type, amount, balanceDelta, lockedDelta, links = {}, description = null, actorUserId = null, stableId = null) => {
        const w = wallets[companyId];
        w.balance += balanceDelta;
        w.locked += lockedDelta;
        const n = stableId ?? ++wtxSeq;
        await put("walletTransaction", uid(G.wtx, n), {
            walletId: w.id, type, amount, balanceAfter: w.balance, lockedBalanceAfter: w.locked,
            idempotencyKey: stableId ? `seed:requested-auction:${stableId}` : `seed:wtx:${n}`,
            description, actorUserId, ...links,
        });
    };

    // ───────────────────────── Coin purchases ─────────────────────────
    const coinDefs = [
        { n: 1, buyer: "buyerA", egp: 400000, status: "PAID" },
        { n: 2, buyer: "buyerB", egp: 400000, status: "PAID" },
        { n: 3, buyer: "buyerC", egp: 400000, status: "PAID" },
        { n: 4, buyer: "buyerD", egp: 500, status: "PAID" },
        { n: 5, buyer: "buyerA", egp: 20000, status: "PENDING" },
        { n: 6, buyer: "buyerB", egp: 15000, status: "FAILED", failureReason: "Card declined by issuer" },
        { n: 7, buyer: "buyerC", egp: 8000, status: "CANCELLED" },
        { n: 8, buyer: "buyerA", egp: 5000, status: "REFUNDED" },
    ];
    for (const c of coinDefs) {
        const b = BUY[c.buyer];
        const id = uid(G.coin, c.n);
        const paid = ["PAID", "REFUNDED"].includes(c.status);
        await put("coinPurchase", id, {
            companyId: b.c.id, purchasedById: b.u.id, amountEgp: c.egp, spxAmount: c.egp,
            paymentProvider: "PAYMOB",
            providerPaymentId: paid ? `seed-pay-${c.n}` : null,
            providerOrderId: paid ? `seed-order-${c.n}` : null,
            providerTransactionId: paid ? `seed-txn-${c.n}` : null,
            status: c.status, paidAt: paid ? ago(40 * DAY) : null, failureReason: c.failureReason ?? null,
        });
        if (paid) await ledger(b.c.id, "PURCHASE_CREDIT", c.egp, c.egp, 0, { coinPurchaseId: id }, "Coin purchase (seed)");
        if (c.status === "REFUNDED") await ledger(b.c.id, "PURCHASE_REFUND", c.egp, -c.egp, 0, { coinPurchaseId: id }, "Coin purchase refunded");
    }
    await ledger(C.main.id, "ADMIN_CREDIT", 5000, 5000, 0, {}, "Manual credit (seed)", U.siteAdmin.id);
    await ledger(C.delta.id, "ADMIN_CREDIT", 3000, 3000, 0, {}, "Manual credit (seed)", U.siteAdmin.id);
    await ledger(C.delta.id, "ADMIN_DEBIT", 1000, -1000, 0, {}, "Manual correction (seed)", U.siteAdmin.id);

    // ───────────────────────── Listings ─────────────────────────
    const SELLERS = {
        main: { company: C.main, creator: U.owner, manager: U.seller, loc: { governorate: "Assiut", city: "Assiut", fullAddress: "Industrial Zone, Assiut, Egypt" } },
        delta: { company: C.delta, creator: U.deltaSeller, manager: U.deltaOwner, loc: { governorate: "Cairo", city: "10th of Ramadan", fullAddress: "Heavy Industrial Zone B2, 10th of Ramadan, Cairo" } },
        nile: { company: C.nile, creator: U.nileSeller, manager: U.nileOwner, loc: { governorate: "Alexandria", city: "Borg El Arab", fullAddress: "Borg El Arab Industrial City, Alexandria" } },
        requestedOwner: {
            company: requestedOwner.company,
            creator: requestedOwner,
            manager: requestedOwner,
            loc: {
                governorate: requestedOwner.company.city,
                city: requestedOwner.company.city,
                fullAddress: [requestedOwner.company.street, requestedOwner.company.city, requestedOwner.company.country]
                    .filter(Boolean).join(", "),
            },
        },
    };
    const LM = {}; // listing meta by n

    const mkListing = async (n, o) => {
        const s = SELLERS[o.seller];
        const status = o.status ?? "PUBLISHED";
        const published = ["PUBLISHED", "PAUSED", "SOLD", "ARCHIVED"].includes(status);
        const id = uid(G.listing, n);
        await put("listing", id, {
            title: o.title,
            description: o.description ?? `${o.title}. Seed listing for testing.`,
            type: o.type ?? "FIXED", status, salesMethod: o.salesMethod ?? "FIXED_PRICE",
            price: o.price, totalQuantity: o.total, availableQuantity: o.available ?? o.total,
            reservedQuantity: o.reserved ?? 0, minimumOrderQuantity: o.moq ?? null,
            unit: o.unit ?? "kg", condition: o.condition ?? "SCRAP",
            storageRequirements: o.storage ?? null, defects: o.defects ?? null, specifications: o.specs,
            shippingResponsibility: o.shipping ?? "ANY",
            ...s.loc,
            publishedAt: published ? ago((o.publishedDaysAgo ?? 10) * DAY) : null,
            createdAt: ago((o.ageDays ?? 15) * DAY),
            companyId: s.company.id, createdById: s.creator.id,
            managerId: o.noManager ? null : s.manager.id,
            categoryId: cat[o.cat].id,
        });
        const media = o.media ?? [o.img ?? "metal"];
        for (const [i, m] of media.entries()) {
            const item = typeof m === "string" ? { url: IMG[m], type: "IMAGE" } : m;
            await put("listingMedia", uid(G.media, n * 10 + i), { ...item, displayOrder: i, listingId: id });
        }
        LM[n] = { id, title: o.title, unit: o.unit ?? "kg" };
        return id;
    };

    const fixedListings = [
        { n: 1, seller: "main", cat: "Wood", title: "Mixed Wood Offcuts (Draft)", status: "DRAFT", price: 6, total: 2000, moq: 100, img: "wood", ageDays: 1 },
        { n: 2, seller: "main", cat: "Plastics", title: "Polypropylene Regrind (Awaiting AI Review)", status: "PENDING_AI_REVIEW", price: 19, total: 3000, moq: 100, img: "plastic", ageDays: 2 },
        { n: 3, seller: "delta", cat: "Aluminum", title: "Aluminum Extrusion Offcuts (Manual Review)", status: "PENDING_MANUAL_REVIEW", price: 70, total: 2500, moq: 100, img: "metal", ageDays: 3, defects: "Minor surface oxidation" },
        { n: 4, seller: "delta", cat: "Copper", title: "Bare Bright Copper Wire Scrap", type: "DYNAMIC", price: 285, total: 4000, moq: 50, specs: { material: "Copper", purity: "99.5%", form: "Wire" }, media: ["metal", "machine", { url: "https://example.invalid/seed/copper-video.mp4", type: "VIDEO", publicId: "seed/copper-video", resourceType: "video" }], publishedDaysAgo: 20 },
        { n: 5, seller: "delta", cat: "Aluminum", title: "Baled Aluminum Cans", price: 62, total: 8000, moq: 500, specs: { material: "Aluminum", packaging: "Baled" }, img: "metal", storage: "Keep dry" },
        { n: 6, seller: "nile", cat: "PET", title: "PET Bottle Bales (Clear)", price: 14, total: 6000, available: 5000, moq: 500, shipping: "SELLER", specs: { material: "PET", color: "Clear" }, img: "plastic" },
        { n: 7, seller: "nile", cat: "HDPE", title: "Used HDPE Drums (200L)", type: "DYNAMIC", price: 120, total: 300, available: 100, reserved: 200, moq: 10, unit: "piece", condition: "USED", defects: "Light scratches", img: "plastic" },
        { n: 8, seller: "main", cat: "Leather", title: "Leather Offcuts (Mixed Colors)", price: 95, total: 1200, moq: 25, shipping: "BUYER", img: "paper", noManager: true },
        { n: 9, seller: "nile", cat: "Others", title: "Industrial Textile Rolls", price: 750, total: 80, unit: "piece", condition: "USED", img: "paper" },
        { n: 10, seller: "delta", cat: "Hazardous", title: "Used Solvent Drums (Prohibited)", status: "REJECTED", price: 300, total: 40, unit: "piece", condition: "USED", img: "plastic", ageDays: 6 },
        { n: 11, seller: "main", cat: "Glass", title: "Mixed Glass Bottles (Paused)", status: "PAUSED", price: 6, total: 4000, moq: 200, img: "glass" },
        { n: 12, seller: "delta", cat: "Steel", title: "Steel Rebar Scrap (Sold Out)", status: "SOLD", price: 22, total: 10000, available: 0, moq: 1000, img: "metal", publishedDaysAgo: 40 },
        { n: 13, seller: "nile", cat: "Paper & Cardboard", title: "Old Newspaper Bales (Archived)", status: "ARCHIVED", price: 5, total: 5000, moq: 250, img: "paper", publishedDaysAgo: 90 },
        { n: 14, seller: "main", cat: "Industrial Equipment", title: "CNC Spare Parts Lot (Low Stock)", price: 1500, total: 3, available: 1, moq: 1, unit: "piece", condition: "USED", img: "machine" },
        { n: 15, seller: "main", cat: "Wood", title: "Teak Offcuts", type: "DYNAMIC", price: 18, total: 2500, moq: 100, img: "wood" },
        { n: 16, seller: "main", cat: "Paper & Cardboard", title: "Shredded Paper Bags", price: 7, total: 1500, moq: 100, shipping: "SELLER", img: "paper" },
    ];
    for (const l of fixedListings) await mkListing(l.n, l);

    // Listing docs / reviews / history
    const listingDocs = [
        [1, 4, "SAFETY_DATA_SHEET", "APPROVED", ST.st1.id, null],
        [2, 3, "ORIGIN_CERTIFICATE", "PENDING", null, null],
        [3, 10, "SAFETY_DATA_SHEET", "REJECTED", ST.st1.id, null],
        [4, 5, "QUALITY_CERTIFICATE", "EXPIRED", ST.st1.id, ago(10 * DAY)],
    ];
    for (const [n, l, documentType, status, reviewedById, expiresAt] of listingDocs) {
        await put("listingDocument", uid(G.listingDoc, n), {
            listingId: uid(G.listing, l), documentType, url: `https://example.invalid/seed/listing-${l}/${documentType.toLowerCase()}.pdf`,
            status, expiresAt, reviewedById, reviewedAt: status === "PENDING" ? null : new Date(),
            reviewNotes: status === "REJECTED" ? "Document unreadable" : null,
        });
    }
    const reviews = [
        { n: 1, listing: 4, type: "AI", status: "PASSED", findings: "No policy violations detected." },
        { n: 2, listing: 4, type: "MANUAL", status: "PASSED", reviewerId: ST.st1.id },
        { n: 3, listing: 3, type: "AI", status: "FLAGGED", findings: "Image quality low; weight unclear.", reason: "Needs human check" },
        { n: 4, listing: 10, type: "AI", status: "REJECTED", findings: "Hazardous material detected." },
        { n: 5, listing: 10, type: "MANUAL", status: "REJECTED", reviewerSupportId: U.support.id, reason: "Prohibited category" },
        { n: 6, listing: 11, type: "MANUAL", status: "NEEDS_CHANGES", reviewerAdminId: U.siteAdmin.id, reason: "Add photos of packaging" },
    ];
    for (const r of reviews) {
        await put("listingReview", uid(G.review, r.n), {
            type: r.type, status: r.status, findings: r.findings ?? null, reason: r.reason ?? null,
            listingId: uid(G.listing, r.listing), reviewerId: r.reviewerId ?? null,
            reviewerAdminId: r.reviewerAdminId ?? null, reviewerSupportId: r.reviewerSupportId ?? null,
        });
    }
    const history = [
        [1, 4, U.deltaSeller.id, "price", "270", "285", "Market adjustment"],
        [2, 4, U.deltaSeller.id, "availableQuantity", "4500", "4000", null],
        [3, 11, U.seller.id, "status", "PUBLISHED", "PAUSED", "Out of stock temporarily"],
        [4, 10, U.siteAdmin.id, "status", "PENDING_MANUAL_REVIEW", "REJECTED", "Prohibited category"],
    ];
    for (const [n, l, by, fieldName, oldValue, newValue, reason] of history) {
        await put("listingHistory", uid(G.history, n), { listingId: uid(G.listing, l), changedById: by, fieldName, oldValue, newValue, reason });
    }

    // ───────────────────────── Auctions ─────────────────────────
    const ended = (d) => ({ startsAt: ago((d + 5) * DAY), endsAt: ago(d * DAY) });
    const auctionDefs = [
        { n: 1, seller: "delta", cat: "Metals", img: "metal", title: "Copper & Brass Turnings Lot (Auction)", total: 6000, start: 120000, reserve: 150000, inc: 2000, status: "SCHEDULED", startsAt: ahead(3 * DAY), bids: [], deposits: [] },
        { n: 2, seller: "nile", cat: "Plastics", img: "plastic", title: "Mixed LDPE Film Bales (Auction)", total: 5000, start: 30000, reserve: null, inc: 500, status: "ACTIVE", startsAt: ago(2 * HOUR), endsAt: ahead(4 * DAY), bids: [], deposits: [] },
        { n: 3, seller: "delta", cat: "Metals", img: "metal", title: "Stainless Steel 304 Offcuts (Auction - Ends in 10 Minutes)", total: 3000, start: 90000, reserve: 110000, inc: 2000, status: "ACTIVE", startsAt: ago(2 * DAY), endsAt: ahead(10 * MIN), originalEndsAt: ahead(10 * MIN),
            bids: [["buyerA", 92000, 30 * HOUR], ["buyerB", 96000, 20 * HOUR], ["buyerC", 100000, 6 * HOUR], ["buyerA", 104000, HOUR]],
            deposits: [["buyerA", "PAID"], ["buyerB", "PAID"], ["buyerC", "PAID"]],
            inspections: [{ buyer: "buyerA", status: "PENDING", pay: "PENDING" }] },
        { n: 4, seller: "main", cat: "Industrial Equipment", img: "machine", title: "Used Air Compressors x3 (Auction - Reserve Not Met)", total: 3, unit: "piece", condition: "USED", start: 45000, reserve: 60000, inc: 1000, status: "ACTIVE", startsAt: ago(DAY), endsAt: ahead(2 * DAY),
            bids: [["buyerB", 47000, 20 * HOUR], ["buyerA", 50000, 8 * HOUR]],
            deposits: [["buyerA", "PAID"], ["buyerB", "PAID"], ["buyerD", "PENDING"], ["buyerE", "FAILED"]],
            inspections: [{ buyer: "buyerB", status: "ASSIGNED", pay: "PAID", assigned: true, scheduled: ahead(DAY) }] },
        { n: 5, seller: "nile", cat: "Paper & Cardboard", img: "paper", title: "Office Paper Waste Bales (Auction - Just Ended)", total: 4000, start: 8000, reserve: 12000, inc: 250, status: "ENDED", startsAt: ago(5 * DAY), endsAt: ago(20 * MIN),
            bids: [["buyerC", 8500, 3 * DAY], ["buyerB", 9000, DAY]], deposits: [["buyerB", "PAID"], ["buyerC", "PAID"]],
            inspections: [{ buyer: "buyerC", status: "IN_PROGRESS", pay: "PAID", assigned: true, startedAgo: 2 * HOUR }] },
        { n: 6, seller: "delta", cat: "Metals", img: "metal", title: "Brass Fittings Lot (Auction - Awaiting Payment)", total: 2500, start: 60000, reserve: 70000, inc: 1000, status: "AWAITING_WINNER_PAYMENT", ...ended(1), winnerDeadline: ahead(2 * DAY),
            bids: [["buyerA", 64000, 3 * DAY], ["buyerB", 72000, 2 * DAY]], winner: 1,
            deposits: [["buyerA", "PAID"], ["buyerB", "PAID"]], order: { status: "AWAITING_PAYMENT" } },
        { n: 7, seller: "nile", cat: "Plastics", img: "plastic", title: "PVC Pipe Offcuts (Auction - Second Bidder Offer)", total: 3500, start: 20000, reserve: 22000, inc: 500, status: "OFFERED_TO_SECOND_BIDDER", ...ended(5), winnerDeadline: ago(2 * DAY), secondDeadline: ahead(DAY),
            bids: [["buyerA", 24000, 7 * DAY], ["buyerC", 26000, 6 * DAY]], offered: 0,
            deposits: [["buyerA", "PAID"], ["buyerC", "FORFEITED"]] },
        { n: 8, seller: "delta", cat: "Metals", img: "metal", title: "Aluminum Window Profiles (Auction - Sold, In Escrow)", total: 2000, start: 70000, reserve: 80000, inc: 1000, status: "SOLD", listingStatus: "SOLD", ...ended(6),
            bids: [["buyerC", 80000, 8 * DAY], ["buyerA", 88000, 7 * DAY]], winner: 1,
            deposits: [["buyerA", "PAID"], ["buyerC", "REFUNDED"]],
            order: { status: "ESCROW", shipping: "SHIPPED", carrier: "Bosta", tracking: "BKT-SEED-0008" },
            inspections: [{ buyer: "buyerA", status: "COMPLETED", pay: "PAID", assigned: true, startedAgo: 8 * DAY, completedAgo: 7.5 * DAY, result: "Material matches listing description. Grade OK." }] },
        { n: 9, seller: "main", cat: "Glass", img: "glass", title: "Float Glass Cullet (Auction - Completed)", total: 5000, start: 12000, reserve: 14000, inc: 500, status: "SOLD", listingStatus: "SOLD", ...ended(20),
            bids: [["buyerC", 14000, 22 * DAY], ["buyerB", 15000, 21 * DAY]], winner: 1,
            deposits: [["buyerB", "PAID"], ["buyerC", "REFUNDED"]],
            order: { status: "COMPLETED", shipping: "DELIVERED", carrier: "Aramex", tracking: "ARX-SEED-0009" } },
        { n: 10, seller: "nile", cat: "Leather", img: "paper", title: "Leather Hide Offcuts (Auction - No Sale)", total: 800, start: 9000, reserve: 12000, inc: 250, status: "NO_SALE", ...ended(4),
            bids: [["buyerA", 9500, 6 * DAY]], deposits: [["buyerA", "REFUNDED"]],
            inspections: [{ buyer: "buyerA", status: "CANCELLED", pay: "REFUNDED" }] },
        { n: 11, seller: "delta", cat: "Wood", img: "wood", title: "Kiln-Dried Oak Planks (Auction - Cancelled)", total: 600, unit: "piece", condition: "USED", start: 18000, reserve: 22000, inc: 500, status: "CANCELLED", listingStatus: "ARCHIVED", startsAt: ago(3 * DAY), endsAt: ahead(2 * DAY), cancel: "Seller withdrew the item after a quality issue.",
            bids: [], deposits: [["buyerB", "REFUNDED"]] },
        { n: 12, seller: "nile", cat: "Plastics", img: "plastic", title: "Recycled ABS Pellets (Auction - Disputed)", total: 3000, start: 50000, reserve: 52000, inc: 1000, status: "SOLD", listingStatus: "SOLD", ...ended(12),
            bids: [["buyerC", 55000, 14 * DAY]], winner: 0, deposits: [["buyerC", "PAID"]],
            order: { status: "DISPUTED", shipping: "DELIVERED", carrier: "Bosta", tracking: "BKT-SEED-0012" },
            dispute: { status: "OPEN", openedBy: "buyerC", reason: "Material grade does not match the listing (contaminated pellets).",
                evidence: [["buyerC", "Lab report showing 12% contamination", "https://example.invalid/seed/lab-report.pdf"], ["nileSeller", "Photos of pre-shipment packing and sealed bags", "https://example.invalid/seed/packing.jpg"]] } },
        { n: 13, seller: "delta", cat: "Metals", img: "metal", title: "Copper Cathode Scrap (Auction - Refunded)", total: 1500, start: 150000, reserve: 170000, inc: 2000, status: "SOLD", listingStatus: "SOLD", ...ended(25),
            bids: [["buyerA", 200000, 27 * DAY]], winner: 0, deposits: [["buyerA", "PAID"]],
            order: { status: "REFUNDED", shipping: "DELIVERED", carrier: "Aramex", tracking: "ARX-SEED-0013" },
            dispute: { status: "RESOLVED", openedBy: "buyerA", reason: "Delivered weight was 20% lower than ordered.", resolution: "BUYER_REFUND", resolutionReason: "Weight shortage confirmed by weighbridge slip.",
                evidence: [["buyerA", "Weighbridge slip", "https://example.invalid/seed/weighbridge.pdf"]] } },
        { n: 14, seller: "main", cat: "Metals", img: "metal", title: "Copper Scrap (Awaiting Listing Review)", total: 1200, start: 50000, reserve: null, status: "SCHEDULED", listingStatus: "PENDING_AI_REVIEW", startsAt: null, bids: [], deposits: [] },
        { n: 15, seller: "main", cat: "Plastics", img: "plastic", title: "Newly Scheduled PET Flakes Auction", total: 1800, start: 30000, reserve: null, status: "SCHEDULED", startsAt: ahead(2 * DAY), bids: [], deposits: [] },
        { n: 16, seller: "main", cat: "Wood", img: "wood", title: "Live Pallet Wood Auction", total: 900, start: 30000, reserve: 32000, status: "ACTIVE", startsAt: ago(HOUR), endsAt: ahead(47 * HOUR),
            bids: [["buyerA", 31000, 30 * MIN], ["buyerB", 33000, 10 * MIN]], deposits: [["buyerA", "PAID"], ["buyerB", "PAID"]] },
        { n: 17, seller: "main", cat: "Glass", img: "glass", title: "Ended Glass Cullet Auction (No Sale)", total: 2200, start: 9000, reserve: 12000, status: "NO_SALE", ...ended(2), bids: [], deposits: [] },
        {
            n: 18, seller: "requestedOwner", cat: "Metals", img: "metal",
            title: "Copper Scrap Auction - Requested Winner",
            total: 1000, start: 10000, reserve: 12000, inc: 100, status: "ACTIVE",
            startsAt: ago(HOUR), endInMinutes: 5,
            depositAmount: calculateDeposit(10000), chargeWallet: true,
            bids: [["requestedWinner", 12000, MIN]],
            deposits: [["requestedWinner", "PAID"]],
        },
        {
            n: 19, seller: "requestedOwner", cat: "Plastics", img: "plastic",
            title: "PET Flakes Auction - Ready for Bidding",
            total: 1000, start: 5000, reserve: null, inc: 100, status: "ACTIVE",
            startsAt: ago(HOUR), endInMinutes: 10,
            bids: [], deposits: [],
        },
    ];

    for (const a of auctionDefs) {
        const s = SELLERS[a.seller];
        const listingId = await mkListing(100 + a.n, {
            seller: a.seller, cat: a.cat, title: a.title, price: a.start, total: a.total, unit: a.unit, condition: a.condition,
            salesMethod: "AUCTION", status: a.listingStatus ?? "PUBLISHED",
            available: a.listingStatus === "SOLD" ? 0 : a.total, img: a.img,
        });
        const deposit = a.depositAmount ?? Math.round(a.start * 0.075);
        const auctionId = uid(G.auction, a.n);
        const endsAt = a.endInMinutes
            ? new Date(Date.now() + a.endInMinutes * MIN)
            : a.endsAt ?? null;
        await put("auction", auctionId, {
            listingId, startingPrice: a.start, reservePrice: a.reserve ?? null,
            minimumBidIncrement: calculateBidIncrement(a.start),
            durationDays: a.durationDays ?? 2,
            depositPercentage: 7.5, depositAmount: deposit, startsAt: a.startsAt ?? null,
            startedAt: a.startedAt ?? (a.status === "SCHEDULED" ? null : a.startsAt ?? null),
            endsAt,
            originalEndsAt: a.originalEndsAt ?? endsAt, status: a.status, cancellationReason: a.cancel ?? null,
            winnerPaymentDeadline: a.winnerDeadline ?? null, secondBidderPaymentDeadline: a.secondDeadline ?? null,
        });

        // deposits
        for (const [i, [buyerKey, status]] of a.deposits.entries()) {
            const b = BUY[buyerKey];
            const depId = uid(G.deposit, a.n * 100 + i);
            const wasPaid = ["PAID", "REFUNDED", "FORFEITED"].includes(status);
            await put("auctionDeposit", depId, {
                auctionId, userId: b.u.id, companyId: b.c.id, amount: deposit, status,
                paymentReference: a.chargeWallet && status === "PAID"
                    ? `wallet:${depId}`
                    : wasPaid ? `seed:dep:${a.n}:${buyerKey}` : null,
                paidAt: wasPaid ? ago(a.chargeWallet ? MIN : 4 * DAY) : null,
                refundedAt: status === "REFUNDED" ? ago(DAY) : null,
                forfeitedAt: status === "FORFEITED" ? ago(DAY) : null,
            });
            if (a.chargeWallet && status === "PAID") {
                const buyerWallet = wallets[b.c.id];
                if (buyerWallet) {
                    if (buyerWallet.balance < deposit) {
                        throw new Error(`The requested winner's seeded wallet needs at least ${deposit} BAME for the auction deposit.`);
                    }
                    await ledger(
                        b.c.id, "DEPOSIT_PAYMENT", deposit, -deposit, 0,
                        { auctionDepositId: depId }, "Requested auction participation deposit",
                        b.u.id, 90000 + a.n * 10 + i,
                    );
                } else {
                    const idempotencyKey = `seed:requested-auction:${a.n}:buyer-deposit`;
                    await prisma.$transaction(async (tx) => {
                        const existing = await tx.walletTransaction.findUnique({ where: { idempotencyKey } });
                        if (existing) {
                            const wallet = await tx.wallet.findUnique({ where: { companyId: b.c.id } });
                            if (
                                !wallet ||
                                existing.walletId !== wallet.id ||
                                existing.type !== "DEPOSIT_PAYMENT" ||
                                Number(existing.amount) !== Number(deposit)
                            ) {
                                throw new Error("The existing requested-auction deposit transaction does not match this seed.");
                            }
                            return;
                        }

                        const wallet = await tx.wallet.findUnique({ where: { companyId: b.c.id } });
                        if (!wallet) {
                            throw new Error("The requested winner's company must have a wallet before seeding a paid deposit.");
                        }
                        const debit = await tx.wallet.updateMany({
                            where: { id: wallet.id, balance: { gte: deposit } },
                            data: { balance: { decrement: deposit } },
                        });
                        if (debit.count !== 1) {
                            throw new Error(`The requested winner's wallet needs at least ${deposit} BAME for the auction deposit.`);
                        }
                        const updatedWallet = await tx.wallet.findUnique({ where: { id: wallet.id } });
                        await tx.walletTransaction.create({
                            data: {
                                id: uid(G.wtx, 90000 + a.n * 10 + i),
                                walletId: updatedWallet.id,
                                type: "DEPOSIT_PAYMENT",
                                amount: deposit,
                                balanceAfter: updatedWallet.balance,
                                idempotencyKey,
                                description: "Requested auction participation deposit",
                                actorUserId: b.u.id,
                                auctionDepositId: depId,
                            },
                        });
                    });
                }
                await ledger(
                    C.platform.id, "ESCROW_LOCK", deposit, 0, deposit,
                    { auctionDepositId: depId }, "Lock requested auction participation deposit",
                    b.u.id, 91000 + a.n * 10 + i,
                );
            }
            if (wasPaid && !a.chargeWallet) await ledger(b.c.id, "DEPOSIT_PAYMENT", deposit, -deposit, deposit, { auctionDepositId: depId }, "Auction deposit");
            if (status === "REFUNDED") await ledger(b.c.id, "DEPOSIT_REFUND", deposit, deposit, -deposit, { auctionDepositId: depId }, "Deposit refunded");
            if (status === "FORFEITED") await ledger(b.c.id, "DEPOSIT_FORFEITURE", deposit, 0, -deposit, { auctionDepositId: depId }, "Winner failed to pay");
        }

        // bids
        const bidRows = [];
        for (const [i, [buyerKey, amount, agoMs]] of a.bids.entries()) {
            const b = BUY[buyerKey];
            const id = uid(G.bid, a.n * 100 + i);
            await put("bid", id, { auctionId, userId: b.u.id, companyId: b.c.id, amount, createdAt: ago(agoMs) });
            bidRows.push({ id, buyerKey, amount });
        }
        await prisma.auction.update({
            where: { id: auctionId },
            data: {
                winnerBidId: a.winner != null ? bidRows[a.winner].id : null,
                offeredToBidId: a.offered != null ? bidRows[a.offered].id : null,
            },
        });

        // inspections
        for (const [i, insp] of (a.inspections ?? []).entries()) {
            const b = BUY[insp.buyer];
            const id = uid(G.inspection, a.n * 10 + i);
            const fee = insp.fee ?? 1500;
            await put("inspectionRequest", id, {
                auctionId, requestedById: b.u.id, companyId: b.c.id,
                assignedToId: insp.assigned ? U.support.id : null, assignedById: insp.assigned ? U.siteAdmin.id : null,
                status: insp.status, paymentStatus: insp.pay, serviceFee: fee,
                paymentReference: insp.pay === "PAID" ? `seed:insp:${a.n}:${i}` : null,
                paidAt: insp.pay === "PAID" ? ago(2 * DAY) : null,
                scheduledAt: insp.scheduled ?? null,
                startedAt: ["IN_PROGRESS", "COMPLETED"].includes(insp.status) ? ago(insp.startedAgo ?? DAY) : null,
                completedAt: insp.status === "COMPLETED" ? ago(insp.completedAgo ?? 12 * HOUR) : null,
                result: insp.result ?? null, internalNotes: insp.assigned ? "Seed inspection notes" : null,
            });
            if (insp.pay === "PAID") {
                await ledger(b.c.id, "INSPECTION_FEE_DEBIT", fee, -fee, 0, { inspectionRequestId: id }, "Inspection fee");
                await ledger(C.platform.id, "INSPECTION_FEE_CREDIT", fee, fee, 0, { inspectionRequestId: id }, "Inspection fee received");
            }
        }

        // order (+ dispute)
        if (a.order) {
            const o = a.order;
            const w = bidRows[a.winner];
            const b = BUY[w.buyerKey];
            const orderId = uid(G.order, a.n);
            await put("order", orderId, {
                auctionId, listingId, winningBidId: w.id,
                buyerCompanyId: b.c.id, sellerCompanyId: s.company.id, buyerUserId: b.u.id,
                amount: w.amount, escrowAmount: ["ESCROW", "DISPUTED"].includes(o.status) ? w.amount : 0,
                quantity: a.total, unitPrice: null,
                productSnapshot: { title: a.title, category: a.cat, unit: a.unit ?? "kg", quantity: a.total, saleMethod: "AUCTION" },
                status: o.status, shippingStatus: o.shipping ?? "NOT_STARTED",
                shippingCarrier: o.carrier ?? null, trackingNumber: o.tracking ?? null,
                trackingUrl: o.tracking ? `https://example.invalid/track/${o.tracking}` : null,
                ...orderTimes(o.status, o.shipping ?? "NOT_STARTED"),
            });
            if (o.status !== "AWAITING_PAYMENT") {
                await ledger(b.c.id, "AUCTION_PAYMENT", w.amount, -(w.amount - deposit), -deposit, { orderId }, "Auction payment (deposit applied)");
            }
            if (o.status === "COMPLETED") await ledger(s.company.id, "ESCROW_RELEASE", w.amount, w.amount, 0, { orderId }, "Escrow released to seller");
            if (o.status === "REFUNDED") await ledger(b.c.id, "ESCROW_REFUND", w.amount, w.amount, 0, { orderId }, "Escrow refunded to buyer");

            if (a.dispute) {
                const d = a.dispute;
                const disputeId = uid(G.dispute, a.n);
                await put("orderDispute", disputeId, {
                    orderId, openedById: U[d.openedBy].id, openedByCompanyId: U[d.openedBy].companyId,
                    status: d.status, reason: d.reason, resolution: d.resolution ?? null,
                    resolutionReason: d.resolutionReason ?? null,
                    resolvedById: d.status === "RESOLVED" ? U.siteAdmin.id : null,
                    resolvedAt: d.status === "RESOLVED" ? ago(2 * DAY) : null,
                });
                for (const [i, [userKey, description, url]] of d.evidence.entries()) {
                    await put("disputeEvidence", uid(G.evidence, a.n * 10 + i), { disputeId, submittedById: U[userKey].id, description, url });
                }
            }
        }
    }

    // ───────────────────────── Purchase requests + fixed-price orders ─────────────────────────
    const prDefs = [
        { n: 1, listing: 4, seller: "delta", buyer: "buyerA", qty: 200, price: 285, status: "PENDING", respondDeadline: ahead(2 * DAY) },
        { n: 2, listing: 7, seller: "nile", buyer: "buyerB", qty: 200, price: 120, agreed: 115, status: "APPROVED", responded: true, paymentDeadline: ahead(DAY), reserved: true },
        { n: 3, listing: 6, seller: "nile", buyer: "buyerC", qty: 1000, price: 14, agreed: 14, status: "PAID", responded: true, order: { status: "ESCROW", shipping: "PROCESSING" } },
        { n: 4, listing: 8, seller: "main", buyer: "buyerA", qty: 100, price: 95, status: "REJECTED", responded: true, reason: "Requested quantity not available until next month." },
        { n: 5, listing: 9, seller: "nile", buyer: "buyerB", qty: 20, price: 750, status: "CANCELLED" },
        { n: 6, listing: 4, seller: "delta", buyer: "buyerC", qty: 500, price: 285, status: "EXPIRED", respondDeadline: ago(DAY) },
        { n: 7, listing: 6, seller: "nile", buyer: "buyerA", qty: 800, price: 12, status: "PRICE_CHANGE_PENDING", responded: true, reason: "Listing price changed from 12 to 14 after your request." },
        { n: 8, listing: 12, seller: "delta", buyer: "buyerB", qty: 10000, price: 22, agreed: 22, status: "PAID", responded: true, order: { status: "COMPLETED", shipping: "DELIVERED", carrier: "Aramex", tracking: "ARX-SEED-0108" } },
        { n: 9, listing: 5, seller: "delta", buyer: "buyerD", qty: 600, price: 62, agreed: 60, status: "EXPIRED", responded: true, paymentDeadline: ago(2 * DAY), order: { status: "CANCELLED", shipping: "NOT_STARTED" } },
    ];
    for (const p of prDefs) {
        const b = BUY[p.buyer];
        const s = SELLERS[p.seller];
        const prId = uid(G.pr, p.n);
        const meta = LM[p.listing];
        await put("purchaseRequest", prId, {
            requestedQuantity: p.qty, listingPriceAtRequest: p.price, agreedUnitPrice: p.agreed ?? null,
            status: p.status, responseDeadline: p.respondDeadline ?? null, paymentDeadline: p.paymentDeadline ?? null,
            respondedAt: p.responded ? ago(3 * HOUR) : null, responseReason: p.reason ?? null,
            inventoryReserved: !!p.reserved,
            listingId: meta.id, buyerCompanyId: b.c.id, buyerUserId: b.u.id,
            respondedById: p.responded ? s.manager.id : null,
            listingSnapshot: { title: meta.title, unit: meta.unit, price: p.price },
        });
        if (p.order) {
            const unit = p.agreed ?? p.price;
            const amount = p.qty * unit;
            const orderId = uid(G.order, 100 + p.n);
            await put("order", orderId, {
                listingId: meta.id, purchaseRequestId: prId,
                buyerCompanyId: b.c.id, sellerCompanyId: s.company.id, buyerUserId: b.u.id,
                amount, escrowAmount: p.order.status === "ESCROW" ? amount : 0, quantity: p.qty, unitPrice: unit,
                productSnapshot: { title: meta.title, unit: meta.unit, unitPrice: unit, saleMethod: "FIXED_PRICE" },
                status: p.order.status, shippingStatus: p.order.shipping,
                shippingCarrier: p.order.carrier ?? null, trackingNumber: p.order.tracking ?? null,
                trackingUrl: p.order.tracking ? `https://example.invalid/track/${p.order.tracking}` : null,
                ...orderTimes(p.order.status, p.order.shipping),
            });
            if (!["CANCELLED", "AWAITING_PAYMENT"].includes(p.order.status)) {
                await ledger(b.c.id, "FIXED_PRICE_PAYMENT", amount, -amount, 0, { orderId }, "Fixed-price payment");
            }
            if (p.order.status === "COMPLETED") await ledger(s.company.id, "ESCROW_RELEASE", amount, amount, 0, { orderId }, "Escrow released to seller");
        }
    }

    // ───────────────────────── Support: tickets, reports, notes ─────────────────────────
    const tickets = [
        { n: 1, user: "buyerA", subject: "Cannot pay auction deposit", description: "Payment page keeps loading when I try to pay the deposit.", status: "OPEN", assigned: null, msgs: [["buyerA", "Payment page keeps loading.", false]] },
        { n: 2, user: "seller", subject: "Listing stuck in manual review", description: "My listing has been in review for 3 days.", status: "IN_PROGRESS", assigned: "support", msgs: [["seller", "Any update on my listing?", false], ["support", "We're checking with the review team.", false], ["support", "Internal: waiting on compliance documents.", true]] },
        { n: 3, user: "buyerB", subject: "Where is my order?", description: "Tracking number does not work.", status: "WAITING_FOR_USER", assigned: "support2", msgs: [["buyerB", "Tracking number does not work.", false], ["support2", "Could you send a screenshot of the tracking page?", false]] },
        { n: 4, user: "deltaOwner", subject: "Update company documents", description: "Need to upload a renewed tax registration.", status: "RESOLVED", assigned: "support", msgs: [["deltaOwner", "How do I upload the new document?", false], ["support", "Done, please re-check your profile.", false]] },
        { n: 5, user: "buyerC", subject: "Refund request for coins purchase", description: "I bought coins by mistake.", status: "CLOSED", assigned: "support2", msgs: [["buyerC", "Please refund my last coin purchase.", false], ["support2", "Refund processed.", false]] },
    ];
    for (const t of tickets) {
        const id = uid(G.ticket, t.n);
        await put("supportTicket", id, {
            userId: U[t.user].id, subject: t.subject, description: t.description, status: t.status,
            assignedToId: t.assigned ? U[t.assigned].id : null, createdAt: ago((6 - t.n) * DAY),
        });
        for (const [i, [sender, message, isInternal]] of t.msgs.entries()) {
            await put("supportTicketMessage", uid(G.ticketMsg, t.n * 10 + i), {
                ticketId: id, senderId: U[sender].id, message, isInternal, createdAt: ago((6 - t.n) * DAY - i * 10 * MIN),
            });
        }
    }

    const reports = [
        { n: 1, reporter: "buyerA", type: "LISTING", res: uid(G.listing, 10), reason: "Listing appears to sell hazardous material.", status: "OPEN" },
        { n: 2, reporter: "buyerB", type: "AUCTION", res: uid(G.auction, 3), reason: "Suspicious bidding pattern.", status: "UNDER_REVIEW" },
        { n: 3, reporter: "deltaOwner", type: "ORDER", res: uid(G.order, 12), reason: "Buyer unresponsive after delivery.", status: "ESCALATED" },
        { n: 4, reporter: "nileOwner", type: "DISPUTE", res: uid(G.dispute, 12), reason: "Dispute evidence looks fabricated.", status: "RESOLVED", resolver: "support", resolution: "Reviewed; evidence verified as authentic." },
        { n: 5, reporter: "buyerC", type: "USER", res: U.deltaSeller.id, reason: "Rude messages.", status: "DISMISSED", resolver: "support2", resolution: "No policy violation found." },
        { n: 6, reporter: "seller", type: "COMPANY", res: C.buyerD.id, reason: "Company profile looks fake.", status: "OPEN" },
        { n: 7, reporter: "buyerA", type: "OTHER", res: uid(G.report, 999), reason: "General platform abuse report.", status: "OPEN" },
    ];
    for (const r of reports) {
        await put("supportReport", uid(G.report, r.n), {
            reporterId: U[r.reporter].id, resourceType: r.type, resourceId: r.res, reason: r.reason, status: r.status,
            resolvedById: r.resolver ? U[r.resolver].id : null, resolutionReason: r.resolution ?? null,
        });
    }

    const notes = [
        [1, "support", "LISTING", uid(G.listing, 3), "Seller contacted by phone to confirm weights."],
        [2, "support", "ORDER", uid(G.order, 12), "Buyer shared lab report; waiting for seller response."],
        [3, "support2", "TICKET", uid(G.ticket, 3), "Customer prefers email follow-up."],
    ];
    for (const [n, actor, resourceType, resourceId, note] of notes) {
        await put("supportNote", uid(G.note, n), { actorId: U[actor].id, resourceType, resourceId, note });
    }

    // ───────────────────────── Admin audit logs & notifications ─────────────────────────
    const audits = [
        ["COMPANY_VERIFIED", "COMPANY", C.delta.id, "Documents approved", { documents: 2 }],
        ["COMPANY_REJECTED", "COMPANY", C.rejected.id, "Documents invalid", { documents: 2 }],
        ["LISTING_REJECTED", "LISTING", uid(G.listing, 10), "Prohibited category", null],
        ["AUCTION_CANCELLED", "AUCTION", uid(G.auction, 11), "Seller request", { depositsRefunded: 1 }],
        ["DISPUTE_RESOLVED", "DISPUTE", uid(G.dispute, 13), "Weight shortage confirmed", { resolution: "BUYER_REFUND" }],
        ["WALLET_ADMIN_CREDIT", "WALLET", wallets[C.main.id].id, "Manual credit", { amount: 5000 }],
        ["USER_DEACTIVATED", "USER", U.inactiveSeller.id, "Left the company", null],
    ];
    for (const [i, [action, resourceType, resourceId, reason, details]] of audits.entries()) {
        await put("adminAuditLog", uid(G.audit, i + 1), {
            actorId: U.siteAdmin.id, action, resourceType, resourceId, reason, details: details ?? undefined, createdAt: ago((i + 1) * DAY),
        });
    }

    const adminNotifs = [
        ["siteAdmin", "company-verification:pending", "COMPANY_VERIFICATION_SUBMITTED", "Pending Verification submitted documents.", "COMPANY", C.pending.id, false],
        ["siteAdmin", "listing-review:3", "LISTING_NEEDS_REVIEW", "A listing is waiting for manual review.", "LISTING", uid(G.listing, 3), false],
        ["siteAdmin", "dispute:12", "DISPUTE_OPENED", "A new dispute was opened on an order.", "ORDER", uid(G.order, 12), true],
        ["support", "ticket:1", "TICKET_CREATED", "New support ticket: Cannot pay auction deposit.", "TICKET", uid(G.ticket, 1), false],
        ["support", "report:1", "REPORT_CREATED", "New report on a listing.", "LISTING", uid(G.listing, 10), true],
    ];
    for (const [i, [user, eventKey, type, message, resourceType, resourceId, read]] of adminNotifs.entries()) {
        await put("adminNotification", uid(G.adminNotif, i + 1), {
            userId: U[user].id, eventKey, type, message, resourceType, resourceId, payload: { seed: true }, readAt: read ? ago(HOUR) : null,
        });
    }

    const userNotifs = [
        ["buyerA", "auction:3:outbid", "AUCTION_OUTBID", "You have been outbid on Stainless Steel 304 Offcuts.", "AUCTION", uid(G.auction, 3), false],
        ["buyerB", "auction:6:won", "AUCTION_WON", "You won the Brass Fittings Lot auction. Pay within 2 days.", "AUCTION", uid(G.auction, 6), false],
        ["buyerB", "pr:2:approved", "PURCHASE_REQUEST_APPROVED", "Your purchase request was approved.", "PURCHASE_REQUEST", uid(G.pr, 2), false],
        ["buyerA", "order:8:shipped", "ORDER_SHIPPED", "Your order has been shipped.", "ORDER", uid(G.order, 8), true],
        ["deltaSeller", "listing:4:published", "LISTING_PUBLISHED", "Your listing is now live.", "LISTING", uid(G.listing, 4), true],
        ["nileSeller", "order:12:disputed", "ORDER_DISPUTED", "A buyer opened a dispute on your order.", "ORDER", uid(G.order, 12), false],
        ["buyerC", "auction:7:forfeit", "DEPOSIT_FORFEITED", "Your deposit was forfeited for non-payment.", "AUCTION", uid(G.auction, 7), false],
    ];
    for (const [i, [user, eventKey, type, message, resourceType, resourceId, read]] of userNotifs.entries()) {
        await put("userNotification", uid(G.userNotif, i + 1), {
            userId: U[user].id, eventKey, type, message, resourceType, resourceId, payload: { seed: true }, readAt: read ? ago(2 * HOUR) : null,
        });
    }

    // ───────────────────────── Invitations ─────────────────────────
    const invites = [
        { n: 1, email: "new-seller@bikia.test", role: "SELLER", status: "PENDING", expiresAt: ahead(5 * DAY) },
        { n: 2, email: "accepted-admin@bikia.test", role: "ADMIN", status: "ACCEPTED", expiresAt: ahead(2 * DAY), acceptedAt: ago(DAY) },
        { n: 3, email: "revoked@bikia.test", role: "BUYER", status: "REVOKED", expiresAt: ahead(3 * DAY) },
        { n: 4, email: "expired-invite@bikia.test", role: "SELLER", status: "PENDING", expiresAt: ago(2 * DAY) },
    ];
    for (const i of invites) {
        await put("invitation", uid(G.invitation, i.n), {
            email: i.email, token: `seed-invite-token-${i.n}`, status: i.status, expiresAt: i.expiresAt,
            acceptedAt: i.acceptedAt ?? null, companyId: C.main.id, invitedById: U.owner.id, roleId: roles[i.role].id,
        });
    }

    // ───────────────────────── Addresses ─────────────────────────
    const addresses = [
        { n: 1, user: "buyerA", gov: 1, city: "Nasr City", street: "Abbas El Akkad", building: "12", details: "Floor 3, Apt 8", landmark: "Next to City Stars", phone: "01000000001", isDefault: true },
        { n: 2, user: "buyerA", gov: 2, city: "6th of October", street: "Industrial Zone 3", building: "Factory 45", details: "Gate 2", landmark: null, phone: "01000000002", isDefault: false },
        { n: 3, user: "buyerB", gov: 3, city: "Alexandria", street: "El Horreya", building: "7", details: "Warehouse entrance", landmark: "Near the tram station", phone: "01000000003", isDefault: true },
        { n: 4, user: "buyerD", gov: 2, city: "Giza", street: "Pyramids Road", building: "101", details: "Ground floor", landmark: null, phone: "01000000004", isDefault: true },
    ];
    for (const a of addresses) {
        await put("address", uid(G.address, a.n), {
            userId: U[a.user].id, gov: a.gov, city: a.city, street: a.street, building: a.building,
            details: a.details, landmark: a.landmark, phone: a.phone, isDefault: a.isDefault,
        });
    }

    // ───────────────────────── Persist final wallet balances ─────────────────────────
    for (const w of Object.values(wallets)) {
        await prisma.wallet.update({ where: { id: w.id }, data: { balance: w.balance, lockedBalance: w.locked } });
    }

    for (const [auctionNumber, minutes] of [[18, 5], [19, 10]]) {
        const endsAt = new Date(Date.now() + minutes * MIN);
        await prisma.auction.update({
            where: { id: uid(G.auction, auctionNumber) },
            data: { endsAt, originalEndsAt: endsAt },
        });
    }

    // ───────────────────────── Summary ─────────────────────────
    console.log("\nFull seed completed successfully!");
    console.log("--------------------------------------------");
    console.log("Password for all @bikia.test accounts: BikiaLocalTest!2026");
    console.log("owner.test@example.com password: OwnerTest123!");
    console.log("\nAccounts:");
    console.table(userDefs.map((d) => ({ email: d.email, roles: d.roles.join("+"), company: companyDefs[d.company].name, status: d.status ?? "ACTIVE" })));
    console.log("\nCounts:", {
        companies: Object.keys(C).length,
        users: userDefs.length,
        fixedListings: fixedListings.length,
        auctions: auctionDefs.length,
        purchaseRequests: prDefs.length,
        walletTransactions: wtxSeq,
        tickets: tickets.length,
        reports: reports.length,
    });
    console.log("\nWallet balances:");
    console.table(Object.entries(C).filter(([, c]) => wallets[c.id]).map(([k, c]) => ({ company: c.name, balance: wallets[c.id].balance, locked: wallets[c.id].locked, key: k })));
};

main()
    .catch((error) => {
        console.error("Full seed failed:", error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });