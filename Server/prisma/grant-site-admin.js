import { prisma } from "../src/config/db.js";

const main = async () => {
    const email = process.env.SITE_ADMIN_EMAIL?.trim().toLowerCase();
    if (!email) {
        throw new Error("Set SITE_ADMIN_EMAIL to an existing active user email before running this command.");
    }

    const user = await prisma.user.findUnique({
        where: { email },
        include: { roles: { select: { name: true } } },
    });
    if (!user) {
        throw new Error("The requested user does not exist. Register and activate the account first.");
    }
    if (user.status !== "ACTIVE") {
        throw new Error("Only an active user can be granted SITE_ADMIN.");
    }

    const role = await prisma.role.upsert({
        where: { name: "SITE_ADMIN" },
        create: { name: "SITE_ADMIN" },
        update: {},
    });

    if (!user.roles.some((userRole) => userRole.name === "SITE_ADMIN")) {
        await prisma.user.update({
            where: { id: user.id },
            data: { roles: { connect: { id: role.id } } },
        });
    }

    console.log(`SITE_ADMIN granted to ${user.email} (${user.id}).`);
};

main()
    .catch((error) => {
        console.error("Could not grant SITE_ADMIN:", error.message);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
