import generateError from "../../utils/generate.error.js";

const isUuid = (value) =>
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

const getPlatformWallet = async (db, env = process.env) => {
    const companyId = env.PLATFORM_COMPANY_ID;

    if (!isUuid(companyId)) {
        throw generateError("Platform company configuration is missing or invalid", 503);
    }

    const company = await db.company.findUnique({
        where: { id: companyId },
        include: {
            wallet: true,
            users: {
                select: {
                    roles: {
                        select: { name: true },
                    },
                },
            },
        },
    });

    if (
        !company ||
        !company.isPlatformAccount ||
        !company.wallet ||
        company.wallet.companyId !== company.id 
        // company.users.some((user) =>
        //     user.roles.length !== 1 || user.roles[0].name !== "SITE_ADMIN"
        // )
    ) {
        console.log('company', company);
        console.log('company.wallet', company.wallet);
        console.log('company.users', company.users.map((user) => user.roles[0].name));
        throw generateError("Configured platform company or wallet is invalid", 503);
    }

    return { company, wallet: company.wallet };
};

const rejectPlatformCompany = async (db, companyId) => {
    if (!companyId) {
        throw generateError("Company is required", 403);
    }

    const company = await db.company.findUnique({
        where: { id: companyId },
        select: { id: true, isPlatformAccount: true },
    });

    if (!company) {
        throw generateError("Company not found", 404);
    }

    if (company.isPlatformAccount) {
        throw generateError("The platform company cannot use marketplace services", 403);
    }

    return company;
};

export { getPlatformWallet, rejectPlatformCompany, isUuid };
