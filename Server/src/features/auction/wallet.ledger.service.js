import generateError from "../../utils/generate.error.js";
import { normalizeMoney } from "./money.js";
import {
    notifyCompanyOwners,
    notifyUser,
} from "../notifications/user.notification.service.js";

const walletNotificationType = (type) => {
    if (type === "PURCHASE_CREDIT") return "WALLET_SPX_PURCHASED";
    if (type === "DEPOSIT_PAYMENT") return "WALLET_DEPOSIT_LOCKED";
    if (type === "DEPOSIT_RELEASE") return "WALLET_DEPOSIT_RELEASED";
    if (["DEPOSIT_REFUND", "PURCHASE_REFUND", "ESCROW_REFUND"].includes(type)) {
        return "WALLET_REFUNDED";
    }
    if (["ADMIN_DEBIT", "AUCTION_PAYMENT", "FIXED_PRICE_PAYMENT", "INSPECTION_FEE_DEBIT"].includes(type)) {
        return "WALLET_DEBITED";
    }
    if (["ADMIN_CREDIT", "INSPECTION_FEE_CREDIT", "ESCROW_RELEASE"].includes(type)) {
        return "WALLET_CREDITED";
    }
    return null;
};

const notifyWalletTransaction = async (tx, wallet, transaction, {
    type,
    amount,
    actorUserId,
}) => {
    const notificationType = walletNotificationType(type);
    if (!notificationType || !wallet.companyId) {
        return;
    }

    const company = await tx.company.findUnique({
        where: { id: wallet.companyId },
        select: { isPlatformAccount: true },
    });
    if (!company || company.isPlatformAccount) {
        return;
    }

    const notification = {
        eventKey: `wallet-transaction:${transaction.id}`,
        type: notificationType,
        message: "A wallet transaction was completed.",
        resourceType: "WalletTransaction",
        resourceId: transaction.id,
        payload: { amount: amount.toString(), transactionType: type },
    };
    await notifyCompanyOwners(tx, wallet.companyId, notification);
    if (actorUserId) {
        await notifyUser(tx, actorUserId, notification);
    }
};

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

const addWalletTransaction = async (tx, {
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
}) => {
    const transaction = await tx.walletTransaction.create({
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
    await notifyWalletTransaction(tx, wallet, transaction, { type, amount, actorUserId });
    return transaction;
};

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
        throw generateError("Insufficient SPX wallet balance", 409);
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
