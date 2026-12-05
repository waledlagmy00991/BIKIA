import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";
import { createPaymobIntention } from "../paymob/paymob.service.js";
import { isMockPaymentMode } from "../mock/mock.payment.config.js";
import { notifySiteAdmins } from "../../admin/admin.audit.service.js";

const MIN_PURCHASE_PIASTERS = 1_000;
const MAX_PURCHASE_PIASTERS = 10_000_000;
const AUTHORIZED_PURCHASE_ROLES = new Set(["OWNER", "ADMIN", "BUYER"]);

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

const getActiveCompanyMember = async (db, userId, { allowPlatformAccount = false } = {}) => {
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

    if (user.company.isPlatformAccount && !allowPlatformAccount) {
        throw generateError("The platform company cannot purchase BAME", 403);
    }

    const roleNames = user.roles.map(({ name }) => name);
    const allowed = user.company.isPlatformAccount
        ? roleNames.includes("SITE_ADMIN")
        : roleNames.some((name) => AUTHORIZED_PURCHASE_ROLES.has(name));

    if (!allowed) {
        throw generateError("You are not allowed to purchase BAME for this company", 403);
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

            await notifySiteAdmins(tx, {
                eventKey: `coin-purchase-failed:${purchase.id}`,
                type: "COIN_PURCHASE_FAILED",
                message: "A BAME purchase failed during Paymob checkout initialization.",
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

const getCompanyWalletSummaryService = async ({ userId, db = prisma, env = process.env }) => {
    const user = await getActiveCompanyMember(db, userId, { allowPlatformAccount: true });

    const wallet = await db.wallet.findUnique({
        where: { companyId: user.companyId },
        select: {
            id: true,
            balance: true,
            lockedBalance: true,
            updatedAt: true,
        },
    });

    const [recentPurchases, recentTransactions, recentTransfers] = await Promise.all([
        db.coinPurchase.findMany({
            where: { companyId: user.companyId },
            orderBy: { createdAt: "desc" },
            take: 10,
            select: {
                id: true,
                amountEgp: true,
                spxAmount: true,
                paymentProvider: true,
                status: true,
                paidAt: true,
                failureReason: true,
                createdAt: true,
            },
        }),
        db.walletTransaction.findMany({
            where: { wallet: { companyId: user.companyId } },
            orderBy: { createdAt: "desc" },
            take: 10,
            select: {
                id: true,
                type: true,
                amount: true,
                balanceAfter: true,
                lockedBalanceAfter: true,
                description: true,
                createdAt: true,
            },
        }),
        wallet
            ? db.walletTransfer.findMany({
                  where: {
                      OR: [
                          { fromWalletId: wallet.id },
                          { toWalletId: wallet.id },
                      ],
                  },
                  orderBy: { createdAt: "desc" },
                  take: 10,
              })
            : Promise.resolve([]),
    ]);

    return {
        availableBalance: wallet?.balance?.toString?.() ?? "0.00",
        reservedBalance: wallet?.lockedBalance?.toString?.() ?? "0.00",
        currency: "BAME",
        paymentMode: isMockPaymentMode(env) ? "MOCK" : "PAYMOB",
        recentPurchases: recentPurchases.map((p) => ({
            ...p,
            amountEgp: p.amountEgp?.toString?.() ?? p.amountEgp,
            spxAmount: p.spxAmount?.toString?.() ?? p.spxAmount,
        })),
        recentTransactions: recentTransactions.map((tx) => ({
            ...tx,
            amount: tx.amount?.toString?.() ?? tx.amount,
            balanceAfter: tx.balanceAfter?.toString?.() ?? tx.balanceAfter,
            lockedBalanceAfter: tx.lockedBalanceAfter?.toString?.() ?? tx.lockedBalanceAfter,
        })),
        recentTransfers: recentTransfers.map((transfer) => {
            const sent = wallet ? transfer.fromWalletId === wallet.id : false;
            return {
                id: transfer.id,
                direction: sent ? "sent" : "received",
                amount: transfer.amount?.toString?.() ?? transfer.amount,
                counterpartyName: sent ? transfer.toUserName : transfer.fromUserName,
                counterpartyCompany: sent ? transfer.toCompanyName : transfer.fromCompanyName,
                counterpartyEmail: sent ? transfer.toUserEmail : (transfer.fromUserEmail || null),
                status: transfer.status,
                createdAt: transfer.createdAt,
            };
        }),
    };
};

export {
    AUTHORIZED_PURCHASE_ROLES,
    MAX_PURCHASE_PIASTERS,
    MIN_PURCHASE_PIASTERS,
    createCoinPurchaseService,
    getActiveCompanyMember,
    getCoinPurchaseStatusService,
    getCompanyWalletSummaryService,
    parseAmountEgp,
};
