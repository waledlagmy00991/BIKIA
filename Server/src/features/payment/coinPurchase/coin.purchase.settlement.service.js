import generateError from "../../../utils/generate.error.js";
import { creditAvailableWallet } from "../../auction/wallet.ledger.service.js";
import { getPlatformWallet } from "../../auction/platform.company.service.js";

const settleCoinPurchaseSuccess = async ({
    tx,
    purchase,
    providerTransactionId,
    paidAt = new Date(),
    description,
    env = process.env,
}) => {
    if (purchase.status !== "PENDING") {
        if (
            purchase.status === "PAID" &&
            purchase.providerTransactionId === providerTransactionId
        ) {
            return { processed: false, duplicate: true, status: "PAID" };
        }

        throw generateError("Coin purchase has already been processed", 409);
    }

    const claimed = await tx.coinPurchase.updateMany({
        where: {
            id: purchase.id,
            status: "PENDING",
            providerTransactionId: null,
        },
        data: {
            status: "PAID",
            providerTransactionId,
            paidAt,
            failureReason: null,
        },
    });

    if (claimed.count !== 1) {
        const current = await tx.coinPurchase.findUnique({
            where: { id: purchase.id },
        });

        if (
            current?.status === "PAID" &&
            current.providerTransactionId === providerTransactionId
        ) {
            return { processed: false, duplicate: true, status: "PAID" };
        }

        throw generateError("Coin purchase has already been processed", 409);
    }

    if (env.PLATFORM_COMPANY_ID) {
        await getPlatformWallet(tx, env);
    }

    const company = await tx.company.findUnique({
        where: { id: purchase.companyId },
        select: { id: true, isPlatformAccount: true },
    });

    if (!company || company.isPlatformAccount) {
        throw generateError("Platform company cannot receive a coin purchase credit", 409);
    }

    await creditAvailableWallet(tx, {
        companyId: purchase.companyId,
        amount: purchase.spxAmount,
        type: "PURCHASE_CREDIT",
        idempotencyKey: `coin-purchase-credit:${purchase.id}`,
        description,
        actorUserId: purchase.purchasedById,
        coinPurchaseId: purchase.id,
        createIfMissing: true,
    });

    return { processed: true, duplicate: false, status: "PAID" };
};

export { settleCoinPurchaseSuccess };
