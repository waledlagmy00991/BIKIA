import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";
import { createPaymobIntention } from "../paymob/paymob.service.js";
import { isMockPaymentMode } from "../mock/mock.payment.config.js";
import { notifySiteAdmins } from "../../admin/admin.audit.service.js";
import { notifyUser } from "../../notifications/user.notification.service.js";

const MIN_PURCHASE_PIASTERS = 1_000;
const MAX_PURCHASE_PIASTERS = 10_000_000;
const AUTHORIZED_PURCHASE_ROLES = new Set(["OWNER", "ADMIN", "BUYER", "SELLER"]);

const parseAmountEgp = (value) => {
    const amount = typeof value === "number" ? String(value) : value;

    if (typeof amount !== "string" || !/^\d+(?:\.\d{1,2})?$/.test(amount)) {
        throw generateError("amountEgp must be a positive amount with no more than two decimal places", 400);
    }

    const [whole, fraction = ""] = amount.split(".");
    const piasters = (BigInt(whole) * 100n) + BigInt(fraction.padEnd(2, "0"));

    if (
        piasters < BigInt(MIN_PURCHASE_PIASTERS) ||
        piasters > BigInt(MAX_PURCHASE_PIASTERS)
    ) {
        throw generateError("Purchase amount must be between EGP 10.00 and EGP 100000.00", 400);
    }

    return {
        piasters: Number(piasters),
        amountEgp: `${whole}.${fraction.padEnd(2, "0")}`,
    };
};

const getActiveCompanyMember = async (db, userId) => {
    const user = await db.user.findUnique({
        where: { id: userId },
        select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            status: true,
            companyId: true,
            roles: {
                select: { name: true },
            },
            company: {
                select: {
                    id: true,
                    name: true,
                    country: true,
                    city: true,
                    street: true,
                    isPlatformAccount: true,
                },
            },
        },
    });

    if (!user || user.status !== "ACTIVE") {
        throw generateError("An active authenticated user is required", 403);
    }

    if (!user.company || !user.companyId || user.company.id !== user.companyId) {
        throw generateError("User is not associated with a company", 403);
    }

    if (user.company.isPlatformAccount) {
        throw generateError("The platform company cannot purchase SPX", 403);
    }

    if (!user.roles.some(({ name }) => AUTHORIZED_PURCHASE_ROLES.has(name))) {
        throw generateError("You are not allowed to purchase SPX for this company", 403);
    }

    return user;
};

const createCoinPurchaseService = async ({
    amountEgp,
    userId,
    db = prisma,
    createIntention = createPaymobIntention,
    env = process.env,
}) => {
    const parsedAmount = parseAmountEgp(amountEgp);
    const user = await getActiveCompanyMember(db, userId);
    const mockPaymentMode = isMockPaymentMode(env);

    const purchase = await db.coinPurchase.create({
        data: {
            companyId: user.companyId,
            purchasedById: user.id,
            amountEgp: parsedAmount.amountEgp,
            spxAmount: parsedAmount.amountEgp,
            paymentProvider: mockPaymentMode ? "MOCK" : "PAYMOB",
            status: "PENDING",
        },
        select: {
            id: true,
            amountEgp: true,
            spxAmount: true,
        },
    });

    if (mockPaymentMode) {
        return {
            id: purchase.id,
            status: "PENDING",
            amountEgp: purchase.amountEgp,
            spxAmount: purchase.spxAmount,
            currency: "EGP",
            paymentMode: "MOCK",
            mockPaymentUrl: `/api/mock-payments/${purchase.id}`,
        };
    }

    try {
        const intention = await createIntention({
            purchase: {
                id: purchase.id,
                amountPiasters: parsedAmount.piasters,
            },
            user,
            company: user.company,
        });

        await db.coinPurchase.update({
            where: { id: purchase.id },
            data: {
                providerPaymentId: intention.providerPaymentId,
                providerOrderId: intention.providerOrderId,
            },
        });

        return {
            id: purchase.id,
            status: "PENDING",
            amountEgp: purchase.amountEgp,
            spxAmount: purchase.spxAmount,
            currency: "EGP",
            checkoutUrl: intention.checkoutUrl,
        };
    } catch (error) {
        await db.$transaction(async (tx) => {
            await tx.coinPurchase.update({
                where: { id: purchase.id },
                data: {
                    status: "FAILED",
                    failureReason: "PAYMOB_INTENTION_FAILED",
                },
            });
            await notifyUser(tx, user.id, {
                eventKey: `coin-purchase-failed:${purchase.id}`,
                type: "WALLET_PAYMENT_FAILED",
                message: "Your SPX purchase could not be completed.",
                resourceType: "CoinPurchase",
                resourceId: purchase.id,
            });

            await notifySiteAdmins(tx, {
                eventKey: `coin-purchase-failed:${purchase.id}`,
                type: "COIN_PURCHASE_FAILED",
                message: "An SPX purchase failed during Paymob checkout initialization.",
                resourceType: "CoinPurchase",
                resourceId: purchase.id,
                payload: { reason: "PAYMOB_INTENTION_FAILED" },
            });
        });

        throw error;
    }
};

const getCoinPurchaseStatusService = async ({ purchaseId, userId, db = prisma }) => {
    const user = await getActiveCompanyMember(db, userId);
    const purchase = await db.coinPurchase.findFirst({
        where: {
            id: purchaseId,
            companyId: user.companyId,
        },
        select: {
            id: true,
            amountEgp: true,
            spxAmount: true,
            paymentProvider: true,
            status: true,
            paidAt: true,
            failureReason: true,
            createdAt: true,
            updatedAt: true,
        },
    });

    if (!purchase) {
        throw generateError("Coin purchase not found", 404);
    }

    return {
        ...purchase,
        currency: "EGP",
    };
};

export {
    AUTHORIZED_PURCHASE_ROLES,
    MAX_PURCHASE_PIASTERS,
    MIN_PURCHASE_PIASTERS,
    createCoinPurchaseService,
    getActiveCompanyMember,
    getCoinPurchaseStatusService,
    parseAmountEgp,
};
