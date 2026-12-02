
import { prisma } from "../src/config/db.js";
import bcryptjs from "bcryptjs";

const main = async () => {
    // 1. Create roles if they don't exist
    const getOrCreateRole = async (name) => {
        const existingRole = await prisma.role.findUnique({
            where: { name },
        });

        if (existingRole) {
            return existingRole;
        }

        return prisma.role.create({
            data: { name },
        });
    };

    const ownerRole = await getOrCreateRole("OWNER");
    const adminRole = await getOrCreateRole("ADMIN");
    const buyerRole = await getOrCreateRole("BUYER");
    const sellerRole = await getOrCreateRole("SELLER");
    const siteAdminRole = await getOrCreateRole("SITE_ADMIN");
    const supportTeamRole = await getOrCreateRole("SUPPORT_TEAM");

    // 2. Create or update the verified test company
    const company = await prisma.company.upsert({
        where: {
            email: "rescue.test@example.com",
        },
        update: {
            name: "BIKIA Test Company",
            phone: "201000000002",
            country: "Egypt",
            city: "Assiut",
            street: "Test Street",
            verificationStatus: "VERIFIED",
            status: "verified",
        },
        create: {
            name: "BIKIA Test Company",
            email: "rescue.test@example.com",
            phone: "201000000002",
            country: "Egypt",
            city: "Assiut",
            street: "Test Street",
            verificationStatus: "VERIFIED",
            status: "verified",
        },
    });

    // 3. Hash the test password
    const hashedPassword = await bcryptjs.hash("OwnerTest123!", 10);

    // 4. Create or update the test owner
    const owner = await prisma.user.upsert({
        where: {
            email: "owner.test@example.com",
        },
        update: {
            name: "BIKIA Test Owner",
            password: hashedPassword,
            phone: "201000000001",
            status: "ACTIVE",

            company: {
                connect: { id: company.id },
            },

            roles: {
                set: [{ id: ownerRole.id }],
            },
        },
        create: {
            name: "BIKIA Test Owner",
            email: "owner.test@example.com",
            password: hashedPassword,
            phone: "201000000001",
            status: "ACTIVE",

            company: {
                connect: { id: company.id },
            },

            roles: {
                connect: [{ id: ownerRole.id }],
            },
        },
    });

    const documentedPassword = await bcryptjs.hash("BikiaLocalTest!2026", 10);

    const upsertCompany = async (data) => prisma.company.upsert({
        where: { email: data.email },
        update: {
            name: data.name,
            phone: data.phone,
            country: data.country ?? "Egypt",
            city: data.city ?? "Assiut",
            street: data.street ?? "Seed Street",
            verificationStatus: data.verificationStatus ?? "NOT_SUBMITTED",
            status: data.status ?? "unverified",
            isPlatformAccount: data.isPlatformAccount ?? false,
        },
        create: {
            name: data.name,
            email: data.email,
            phone: data.phone,
            country: data.country ?? "Egypt",
            city: data.city ?? "Assiut",
            street: data.street ?? "Seed Street",
            verificationStatus: data.verificationStatus ?? "NOT_SUBMITTED",
            status: data.status ?? "unverified",
            isPlatformAccount: data.isPlatformAccount ?? false,
        },
    });

    const upsertSeedUser = async ({ email, name, phone, roleId, companyId }) => prisma.user.upsert({
        where: { email },
        update: {
            name,
            password: documentedPassword,
            phone,
            status: "ACTIVE",
            company: { connect: { id: companyId } },
            roles: { set: [{ id: roleId }] },
        },
        create: {
            name,
            email,
            password: documentedPassword,
            phone,
            status: "ACTIVE",
            company: { connect: { id: companyId } },
            roles: { connect: [{ id: roleId }] },
        },
    });

    const upsertVerificationDocuments = async (companyId, status, notes) => {
        for (const documentType of ["COMMERCIAL_REGISTRATION", "TAX_REGISTRATION"]) {
            await prisma.companyDocument.upsert({
                where: {
                    companyId_documentType: { companyId, documentType },
                },
                update: {
                    status,
                    reviewNotes: notes,
                    reviewedAt: status === "PENDING" ? null : new Date(),
                },
                create: {
                    companyId,
                    documentType,
                    url: `https://example.invalid/${companyId}/${documentType.toLowerCase()}.pdf`,
                    publicId: `seed/${companyId}/${documentType.toLowerCase()}`,
                    status,
                    reviewNotes: notes,
                    reviewedAt: status === "PENDING" ? null : new Date(),
                },
            });
        }
    };

    const sellerTeam = [
        { email: "seller-owner@bikia.test", name: "Seed Seller Owner", phone: "201099000001", roleId: ownerRole.id },
        { email: "seller@bikia.test", name: "Seed Seller", phone: "201099000002", roleId: sellerRole.id },
        { email: "company-admin@bikia.test", name: "Seed Company Admin", phone: "201099000003", roleId: adminRole.id },
    ];

    for (const member of sellerTeam) {
        await upsertSeedUser({ ...member, companyId: company.id });
    }

    const platformCompany = await upsertCompany({
        name: "Bikia Platform",
        email: "platform@bikia.test",
        phone: "201099000010",
        verificationStatus: "VERIFIED",
        status: "verified",
        isPlatformAccount: true,
    });

    await upsertSeedUser({
        email: "site-admin@bikia.test",
        name: "Seed Site Admin",
        phone: "201099000011",
        roleId: siteAdminRole.id,
        companyId: platformCompany.id,
    });

    await prisma.wallet.upsert({
        where: { companyId: platformCompany.id },
        update: {},
        create: { companyId: platformCompany.id },
    });

    const supportCompany = await upsertCompany({
        name: "Support Operations",
        email: "support-company@bikia.test",
        phone: "201099000020",
        verificationStatus: "VERIFIED",
        status: "verified",
    });

    await upsertSeedUser({
        email: "support@bikia.test",
        name: "Seed Support",
        phone: "201099000021",
        roleId: supportTeamRole.id,
        companyId: supportCompany.id,
    });

    const buyerCompanies = [
        { key: "A", name: "Seed Buyer A", phone: "201099000030" },
        { key: "B", name: "Seed Buyer B", phone: "201099000031" },
        { key: "C", name: "Seed Buyer C", phone: "201099000032" },
    ];

    for (const buyer of buyerCompanies) {
        const buyerCompany = await upsertCompany({
            name: buyer.name,
            email: `buyer-${buyer.key.toLowerCase()}-company@bikia.test`,
            phone: buyer.phone,
            verificationStatus: "VERIFIED",
            status: "verified",
        });

        await upsertSeedUser({
            email: `buyer-${buyer.key.toLowerCase()}@bikia.test`,
            name: `Seed Buyer ${buyer.key}`,
            phone: `${buyer.phone}1`,
            roleId: buyerRole.id,
            companyId: buyerCompany.id,
        });

        await prisma.wallet.upsert({
            where: { companyId: buyerCompany.id },
            update: {},
            create: { companyId: buyerCompany.id },
        });
    }

    const pendingCompany = await upsertCompany({
        name: "Pending Verification",
        email: "pending-company@bikia.test",
        phone: "201099000040",
        verificationStatus: "PENDING",
        status: "pending",
    });

    await upsertSeedUser({
        email: "pending-owner@bikia.test",
        name: "Seed Pending Owner",
        phone: "201099000041",
        roleId: ownerRole.id,
        companyId: pendingCompany.id,
    });

    await upsertVerificationDocuments(pendingCompany.id, "PENDING", null);

    const rejectedCompany = await upsertCompany({
        name: "Rejected Verification",
        email: "rejected-company@bikia.test",
        phone: "201099000050",
        verificationStatus: "REJECTED",
        status: "rejected",
    });

    await upsertSeedUser({
        email: "rejected-owner@bikia.test",
        name: "Seed Rejected Owner",
        phone: "201099000051",
        roleId: ownerRole.id,
        companyId: rejectedCompany.id,
    });

    await upsertVerificationDocuments(rejectedCompany.id, "REJECTED", "Seed fixture: documents rejected for testing.");

    const unverifiedCompany = await upsertCompany({
        name: "Unverified Company",
        email: "unverified-company@bikia.test",
        phone: "201099000060",
        verificationStatus: "NOT_SUBMITTED",
        status: "unverified",
    });

    await upsertSeedUser({
        email: "unverified-owner@bikia.test",
        name: "Seed Unverified Owner",
        phone: "201099000061",
        roleId: ownerRole.id,
        companyId: unverifiedCompany.id,
    });

    // 5. Seed default allowed material categories
    const defaultCategories = [
        { name: "Metals", description: "Scrap and industrial metals" },
        { name: "Plastics", description: "Recyclable plastics and polymers" },
        { name: "Paper & Cardboard", description: "Paper, cardboard, and pulp materials" },
        { name: "Glass", description: "Recyclable glass materials" },
        { name: "Leather", description: "Leather scraps and hides" },
        { name: "Wood", description: "Timber, pallets, and wood waste" },
        { name: "Industrial Equipment", description: "Reusable industrial machinery and parts" },
        { name: "Others", description: "Other allowed recyclable materials" },
    ];

    for (const cat of defaultCategories) {
        const existingCategory = await prisma.materialCategory.findFirst({
            where: {
                name: { equals: cat.name, mode: "insensitive" },
                parentCategoryId: null,
            },
        });

        if (!existingCategory) {
            await prisma.materialCategory.create({
                data: {
                    name: cat.name,
                    description: cat.description,
                    eligibility: "ALLOWED",
                    isActive: true,
                },
            });
        }
    }

    // 6. Get categories for listings
    const categories = await prisma.materialCategory.findMany({
        where: {
            parentCategoryId: null,
        },
    });

    const categoryMap = {};

    categories.forEach((category) => {
        categoryMap[category.name.toLowerCase()] = category.id;
    });

    // 7. Create published test listings
    const testListings = [
        {
            title: "Industrial Steel Scrap",
            description:
                "High-quality industrial steel scrap suitable for recycling and manufacturing. Available in large quantities with good material consistency.",
            type: "FIXED",
            price: 25000,
            totalQuantity: 5000,
            availableQuantity: 5000,
            minimumOrderQuantity: 100,
            unit: "kg",
            condition: "SCRAP",
            governorate: "Assiut",
            city: "Assiut",
            fullAddress: "Industrial Zone, Assiut, Egypt",
            category: "Metals",
            specifications: {
                material: "Steel",
                grade: "Industrial",
                color: "Silver",
            },
            media: [
                {
                    url: "https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?w=800",
                    type: "IMAGE",
                    displayOrder: 0,
                },
            ],
        },

        {
            title: "Recycled Plastic Granules",
            description:
                "Clean recycled plastic granules suitable for plastic manufacturing and industrial production.",
            type: "DYNAMIC",
            price: 18000,
            totalQuantity: 2500,
            availableQuantity: 2500,
            minimumOrderQuantity: 50,
            unit: "kg",
            condition: "USED",
            governorate: "Assiut",
            city: "Assiut",
            fullAddress: "Industrial Zone, Assiut, Egypt",
            category: "Plastics",
            specifications: {
                material: "Plastic",
                type: "Recycled Granules",
                quality: "Good",
            },
            media: [
                {
                    url: "https://images.unsplash.com/photo-1567095761054-7a02e69e5c43?w=800",
                    type: "IMAGE",
                    displayOrder: 0,
                },
            ],
        },

        {
            title: "Used Cardboard and Paper Waste",
            description:
                "Compressed cardboard and paper waste collected from industrial facilities. Ideal for recycling factories.",
            type: "FIXED",
            price: 8500,
            totalQuantity: 3000,
            availableQuantity: 3000,
            minimumOrderQuantity: 200,
            unit: "kg",
            condition: "SCRAP",
            governorate: "Assiut",
            city: "Assiut",
            fullAddress: "Industrial Zone, Assiut, Egypt",
            category: "Paper & Cardboard",
            specifications: {
                material: "Cardboard",
                type: "Mixed Paper",
                packaging: "Compressed",
            },
            media: [
                {
                    url: "https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?w=800",
                    type: "IMAGE",
                    displayOrder: 0,
                },
            ],
        },

        {
            title: "Industrial Glass Waste",
            description:
                "Reusable and recyclable glass materials collected from manufacturing operations.",
            type: "DYNAMIC",
            price: 12000,
            totalQuantity: 1500,
            availableQuantity: 1500,
            minimumOrderQuantity: 100,
            unit: "kg",
            condition: "SCRAP",
            governorate: "Assiut",
            city: "Assiut",
            fullAddress: "Industrial Zone, Assiut, Egypt",
            category: "Glass",
            specifications: {
                material: "Glass",
                color: "Mixed",
                type: "Industrial Waste",
            },
            media: [
                {
                    url: "https://images.unsplash.com/photo-1513475382585-d06e58bcb0e0?w=800",
                    type: "IMAGE",
                    displayOrder: 0,
                },
            ],
        },

        {
            title: "Reclaimed Wooden Pallets",
            description:
                "Used industrial wooden pallets in good condition. Suitable for warehouse operations and wood recycling.",
            type: "FIXED",
            price: 450,
            totalQuantity: 200,
            availableQuantity: 200,
            minimumOrderQuantity: 10,
            unit: "piece",
            condition: "USED",
            governorate: "Assiut",
            city: "Assiut",
            fullAddress: "Industrial Zone, Assiut, Egypt",
            category: "Wood",
            specifications: {
                material: "Wood",
                type: "Pallets",
                condition: "Reusable",
            },
            media: [
                {
                    url: "https://images.unsplash.com/photo-1513467655676-561b7d489a88?w=800",
                    type: "IMAGE",
                    displayOrder: 0,
                },
            ],
        },

        {
            title: "Second-Hand Industrial Machinery",
            description:
                "Used industrial machinery available for resale. Suitable for factories looking for reusable equipment and spare parts.",
            type: "DYNAMIC",
            price: 75000,
            totalQuantity: 5,
            availableQuantity: 5,
            minimumOrderQuantity: 1,
            unit: "piece",
            condition: "USED",
            governorate: "Assiut",
            city: "Assiut",
            fullAddress: "Industrial Zone, Assiut, Egypt",
            category: "Industrial Equipment",
            specifications: {
                material: "Industrial Equipment",
                condition: "Working",
                usage: "Manufacturing",
            },
            media: [
                {
                    url: "https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=800",
                    type: "IMAGE",
                    displayOrder: 0,
                },
            ],
        },
    ];

    for (const listing of testListings) {
        const categoryId = categoryMap[listing.category.toLowerCase()];

        if (!categoryId) {
            throw new Error(`Category not found: ${listing.category}`);
        }

        const { category, media, ...listingData } = listing;

        const existingListing = await prisma.listing.findFirst({
            where: {
                title: listing.title,
                companyId: company.id,
            },
        });

        const data = {
            ...listingData,
            status: "PUBLISHED",
            salesMethod: "FIXED_PRICE",
            publishedAt: existingListing?.publishedAt ?? new Date(),
            companyId: company.id,
            createdById: owner.id,
            categoryId,
        };

        if (existingListing) {
            await prisma.listing.update({
                where: {
                    id: existingListing.id,
                },
                data: {
                    ...data,
                    media: {
                        deleteMany: {},
                        create: media,
                    },
                },
            });
        } else {
            await prisma.listing.create({
                data: {
                    ...data,
                    media: {
                        create: media,
                    },
                },
            });
        }
    }

    await prisma.listing.updateMany({
        where: {
            status: "PUBLISHED",
            publishedAt: null,
        },
        data: {
            publishedAt: new Date(),
        },
    });

    console.log("\nSeed completed successfully!");
    console.log("--------------------------------");
    console.log("Company:", company.name);
    console.log("Company verification:", company.verificationStatus);
    console.log("Owner name:", owner.name);
    console.log("Owner email:", owner.email);
    console.log("Test password: OwnerTest123!");
    console.log("Documented accounts: seller-owner@bikia.test, seller@bikia.test, company-admin@bikia.test");
    console.log("Documented password: BikiaLocalTest!2026");
    console.log("Published listings:", testListings.length);

    console.log("Available roles:", [
        ownerRole.name,
        adminRole.name,
        buyerRole.name,
        sellerRole.name,
        siteAdminRole.name,
        supportTeamRole.name,
    ]);
};

main()
    .catch((error) => {
        console.error("Seed failed:", error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
