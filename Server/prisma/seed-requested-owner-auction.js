import "dotenv/config";
import { calculateBidIncrement, calculateDeposit } from "../src/features/auction/auction.service.js";
import { joinAuction, placeBid } from "../src/features/auction/auction.lifecycle.service.js";
import { getPlatformWallet } from "../src/features/auction/platform.company.service.js";
import { prisma } from "../src/config/db.js";

const OWNER_EMAIL = "nonanonam178@gmail.com";
const BIDDER_EMAILS = [
    "buyer-a@bikia.test",
    "buyer-b@bikia.test",
    "buyer-c@bikia.test",
];
const LISTING_ID = "544fb88b-9af1-4056-b903-25e8ee1f7dfe";
const AUCTION_ID = "626d9424-8987-47f7-909a-69aa912e5293";
const STARTING_PRICE = 1_000;
const FIXTURE_TITLE = "Live bid test for nonanonam178@gmail.com";
const MINUTE = 60 * 1000;

const requireSeedMember = async (email, requiredRoles) => {
    const user = await prisma.user.findUnique({
        where: { email },
        include: {
            roles: { select: { name: true } },
            company: {
                select: {
                    id: true,
                    verificationStatus: true,
                    isPlatformAccount: true,
                    city: true,
                    street: true,
                },
            },
        },
    });

    if (
        !user ||
        user.status !== "ACTIVE" ||
        user.company.verificationStatus !== "VERIFIED" ||
        user.company.isPlatformAccount ||
        !user.roles.some(({ name }) => requiredRoles.includes(name))
    ) {
        throw new Error(`Seed account is missing, inactive, or ineligible: ${email}`);
    }

    return user;
};

const createAuctionData = (listingId, now) => {
    const startedAt = new Date(now.getTime() - 60 * MINUTE);
    const initialEnd = new Date(now.getTime() + 30 * MINUTE);
    return {
        id: AUCTION_ID,
        listingId,
        startingPrice: STARTING_PRICE,
        reservePrice: null,
        minimumBidIncrement: calculateBidIncrement(STARTING_PRICE),
        durationDays: 1,
        depositPercentage: 7.5,
        depositAmount: calculateDeposit(STARTING_PRICE),
        startsAt: startedAt,
        startedAt,
        endsAt: initialEnd,
        originalEndsAt: initialEnd,
        status: "ACTIVE",
    };
};

const getFixtureAuction = async (owner, category, now) => {
    let listing = await prisma.listing.findUnique({
        where: { id: LISTING_ID },
        include: { auction: true },
    });

    if (listing && (listing.companyId !== owner.companyId || listing.title !== FIXTURE_TITLE)) {
        throw new Error("The deterministic fixture listing ID is already used by another record.");
    }

    if (!listing) {
        const existingAuction = await prisma.auction.findUnique({ where: { id: AUCTION_ID } });
        if (existingAuction) {
            throw new Error("The deterministic fixture auction ID is already used by another record.");
        }

        const startedAt = new Date(now.getTime() - 60 * MINUTE);
        listing = await prisma.$transaction(async (tx) => {
            const createdListing = await tx.listing.create({
                data: {
                    id: LISTING_ID,
                    title: FIXTURE_TITLE,
                    description: "Test listing created for auction bidding verification.",
                    type: "FIXED",
                    status: "PUBLISHED",
                    salesMethod: "AUCTION",
                    price: STARTING_PRICE,
                    totalQuantity: 100,
                    availableQuantity: 100,
                    reservedQuantity: 0,
                    minimumOrderQuantity: null,
                    unit: "kg",
                    condition: "SCRAP",
                    storageRequirements: null,
                    defects: null,
                    specifications: null,
                    governorate: owner.company.city,
                    city: owner.company.city,
                    fullAddress: owner.company.street,
                    shippingResponsibility: "ANY",
                    publishedAt: startedAt,
                    createdAt: startedAt,
                    companyId: owner.companyId,
                    createdById: owner.id,
                    managerId: null,
                    categoryId: category.id,
                },
            });

            const auction = await tx.auction.create({
                data: createAuctionData(createdListing.id, now),
            });

            return { ...createdListing, auction };
        });
    }

    let auction = listing.auction;
    if (auction && auction.id !== AUCTION_ID) {
        throw new Error("The fixture listing already belongs to a different auction.");
    }
    if (!auction) {
        const existingAuction = await prisma.auction.findUnique({ where: { id: AUCTION_ID } });
        if (existingAuction) {
            throw new Error("The deterministic fixture auction ID is already used by another record.");
        }
        auction = await prisma.auction.create({
            data: createAuctionData(listing.id, now),
        });
    }
    if (auction.listingId !== LISTING_ID) {
        throw new Error("The fixture listing does not have its expected auction.");
    }
    if (auction.status !== "ACTIVE" || listing.status !== "PUBLISHED") {
        throw new Error("The existing fixture auction is not active and published; refusing to alter it.");
    }

    return auction;
};

const main = async () => {
    const owner = await requireSeedMember(OWNER_EMAIL, ["OWNER", "ADMIN"]);
    const bidders = [];
    for (const email of BIDDER_EMAILS) {
        bidders.push(await requireSeedMember(email, ["BUYER", "ADMIN", "OWNER"]));
    }

    if (new Set(bidders.map(({ companyId }) => companyId)).size !== bidders.length) {
        throw new Error("Fixture bidders must belong to three different companies.");
    }
    if (bidders.some(({ companyId }) => companyId === owner.companyId)) {
        throw new Error("A seller-company account cannot bid on its own auction.");
    }

    const category = await prisma.materialCategory.findFirst({
        where: {
            name: { equals: "Metals", mode: "insensitive" },
            parentCategoryId: null,
            eligibility: "ALLOWED",
            isActive: true,
        },
        select: { id: true },
    });
    if (!category) {
        throw new Error("An active, allowed Metals category is required for this fixture.");
    }

    const { company: platformCompany } = await getPlatformWallet(prisma);
    if (platformCompany.id === owner.companyId) {
        throw new Error("The requested owner cannot be the platform company.");
    }

    const depositAmount = calculateDeposit(STARTING_PRICE);
    for (const bidder of bidders) {
        const wallet = await prisma.wallet.findUnique({
            where: { companyId: bidder.companyId },
            select: { balance: true },
        });
        if (!wallet || wallet.balance.lessThan(depositAmount)) {
            throw new Error(`The bidder cannot cover the required deposit: ${bidder.email}`);
        }
    }

    const now = new Date();
    const auction = await getFixtureAuction(owner, category, now);
    const existingBids = await prisma.bid.findMany({
        where: { auctionId: auction.id },
        select: { companyId: true, amount: true },
        orderBy: [{ amount: "asc" }, { createdAt: "asc" }],
    });

    const bidAmounts = [1_100, 1_200, 1_300];
    if (existingBids.length > 0) {
        const isSeededBidding = existingBids.length === bidders.length &&
            existingBids.every((bid, index) =>
                bid.companyId === bidders[index].companyId &&
                Number(bid.amount) === bidAmounts[index]
            );
        if (!isSeededBidding) {
            throw new Error("The fixture auction already has bids; refusing to alter its bidding history.");
        }

        for (const bidder of bidders) {
            const deposit = await prisma.auctionDeposit.findUnique({
                where: {
                    auctionId_companyId: {
                        auctionId: auction.id,
                        companyId: bidder.companyId,
                    },
                },
                select: { status: true },
            });
            if (deposit?.status !== "PAID") {
                throw new Error("The existing fixture bids are missing a paid participant deposit.");
            }
        }

        const endsAt = new Date(Date.now() + 5 * MINUTE);
        await prisma.auction.update({
            where: { id: auction.id },
            data: { endsAt, originalEndsAt: endsAt },
        });

        console.log("The requested test auction is active; refreshed its end time without changing bids.");
        console.log(JSON.stringify({
            auctionId: auction.id,
            currentHighestBid: Number(existingBids.at(-1).amount),
            endsAt,
        }));
        return;
    }

    for (const bidder of bidders) {
        const deposit = await prisma.auctionDeposit.findUnique({
            where: {
                auctionId_companyId: {
                    auctionId: auction.id,
                    companyId: bidder.companyId,
                },
            },
            select: { status: true },
        });

        if (deposit && deposit.status !== "PAID") {
            throw new Error("A fixture bidder has a non-paid deposit; refusing to replace it.");
        }
        if (!deposit) {
            await joinAuction({
                auctionId: auction.id,
                userId: bidder.id,
                companyId: bidder.companyId,
            });
        }
    }

    for (const [index, bidder] of bidders.entries()) {
        await placeBid({
            auctionId: auction.id,
            amount: bidAmounts[index],
            userId: bidder.id,
            companyId: bidder.companyId,
        });
    }

    const endsAt = new Date(Date.now() + 5 * MINUTE);
    await prisma.auction.update({
        where: { id: auction.id },
        data: { endsAt, originalEndsAt: endsAt },
    });

    console.log("Requested owner auction fixture seeded successfully.");
    console.log(JSON.stringify({
        ownerEmail: OWNER_EMAIL,
        auctionId: auction.id,
        listingId: LISTING_ID,
        bidderCount: bidders.length,
        bids: bidAmounts,
        depositPerBidder: String(calculateDeposit(STARTING_PRICE)),
        endsAt,
    }));
};

main()
    .catch((error) => {
        console.error("Owner auction seed failed:", error.message);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
