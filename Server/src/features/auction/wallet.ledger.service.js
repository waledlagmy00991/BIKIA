import generateError from "../../utils/generate.error.js";
import { normalizeMoney, sameMoney } from "./money.js";

const normalizeAmount = (value) => {
    try {
        return normalizeMoney(value);
    } catch (error) {
        if (error.status === 400) {
            throw generateError("Amount must be a positive value with at most two decimals", 400);
        }
        throw error;
    }
};

const addWalletTransaction = (tx, {
    wallet,
    type,
    amount,
    idempotencyKey,
    description,
    actorUserId,
    coinPurchaseId,
    auctionDepositId,
    orderId,
    inspectionRequestId,
    lockedBalanceAfter,
}) => tx.walletTransaction.create({
    data: {
        walletId: wallet.id,
        type,
        amount,
        balanceAfter: wallet.balance,
        ...(lockedBalanceAfter !== undefined && { lockedBalanceAfter }),
        idempotencyKey,
        ...(description && { description }),
        ...(actorUserId && { actorUserId }),
        ...(coinPurchaseId && { coinPurchaseId }),
        ...(auctionDepositId && { auctionDepositId }),
        ...(orderId && { orderId }),
        ...(inspectionRequestId && { inspectionRequestId }),
    },
});

const debitAvailableWallet = async (tx, {
    companyId,
    amount: inputAmount,
    type,
    idempotencyKey,
    description,
    actorUserId,
    coinPurchaseId,
    auctionDepositId,
    orderId,
    inspectionRequestId,
}) => {
    const amount = normalizeAmount(inputAmount);
    const current = await tx.wallet.findUnique({ where: { companyId } });

    if (!current) {
        throw generateError("Company wallet not found", 404);
    }

    const debited = await tx.wallet.updateMany({
        where: {
            id: current.id,
            balance: { gte: amount },
        },
        data: { balance: { decrement: amount } },
    });

    if (debited.count !== 1) {
        throw generateError("You don't have enough BAME — please top up your wallet", 409);
    }

    const wallet = await tx.wallet.findUnique({ where: { id: current.id } });
    await addWalletTransaction(tx, {
        wallet,
        type,
        amount,
        idempotencyKey,
        description,
        actorUserId,
        coinPurchaseId,
        auctionDepositId,
        orderId,
        inspectionRequestId,
    });

    return wallet;
};

const creditAvailableWallet = async (tx, {
    companyId,
    amount: inputAmount,
    type,
    idempotencyKey,
    description,
    actorUserId,
    coinPurchaseId,
    auctionDepositId,
    orderId,
    inspectionRequestId,
    createIfMissing = false,
}) => {
    const amount = normalizeAmount(inputAmount);
    let wallet = await tx.wallet.findUnique({ where: { companyId } });

    if (!wallet && !createIfMissing) {
        throw generateError("Company wallet not found", 404);
    }

    if (!wallet) {
        wallet = await tx.wallet.create({
            data: { companyId, balance: amount },
        });
    } else {
        wallet = await tx.wallet.update({
            where: { id: wallet.id },
            data: { balance: { increment: amount } },
        });
    }

    await addWalletTransaction(tx, {
        wallet,
        type,
        amount,
        idempotencyKey,
        description,
        actorUserId,
        coinPurchaseId,
        auctionDepositId,
        orderId,
        inspectionRequestId,
    });

    return wallet;
};

const changeLockedBalance = async (tx, {
    walletId,
    amount: inputAmount,
    direction,
    type,
    idempotencyKey,
    description,
    actorUserId,
    auctionDepositId,
    orderId,
}) => {
    const amount = normalizeAmount(inputAmount);
    if (idempotencyKey && tx.walletTransaction.findUnique) {
        const existing = await tx.walletTransaction.findUnique({
            where: { idempotencyKey },
        });
        if (existing) {
            if (
                existing.walletId !== walletId ||
                existing.type !== type ||
                !sameMoney(existing.amount, amount)
            ) {
                throw generateError("Idempotency key was already used for a different wallet operation", 409);
            }
            return tx.wallet.findUnique({ where: { id: walletId } });
        }
    }

    const current = await tx.wallet.findUnique({ where: { id: walletId } });

    if (!current) {
        throw generateError("Platform wallet not found", 503);
    }

    if (direction === "DECREASE") {
        const changed = await tx.wallet.updateMany({
            where: {
                id: walletId,
                lockedBalance: { gte: amount },
            },
            data: { lockedBalance: { decrement: amount } },
        });

        if (changed.count !== 1) {
            throw generateError("Locked escrow balance is inconsistent", 409);
        }
    } else if (direction === "INCREASE") {
        await tx.wallet.update({
            where: { id: walletId },
            data: { lockedBalance: { increment: amount } },
        });
    } else {
        throw generateError("Invalid locked balance operation", 500);
    }

    const wallet = await tx.wallet.findUnique({ where: { id: walletId } });
    await addWalletTransaction(tx, {
        wallet,
        type,
        amount,
        idempotencyKey,
        description,
        actorUserId,
        auctionDepositId,
        orderId,
        lockedBalanceAfter: wallet.lockedBalance,
    });

    return wallet;
};

export {
    addWalletTransaction,
    changeLockedBalance,
    creditAvailableWallet,
    debitAvailableWallet,
    normalizeAmount,
};
