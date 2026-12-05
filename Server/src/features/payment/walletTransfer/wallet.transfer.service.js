import { randomUUID } from "node:crypto";
import { Prisma } from "../../../generated/prisma/client.ts";
import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";
import {
    creditAvailableWallet,
    debitAvailableWallet,
    normalizeAmount,
} from "../../auction/wallet.ledger.service.js";
import { getPlatformWallet } from "../../auction/platform.company.service.js";
import { toDecimal } from "../../auction/money.js";
import { getActiveCompanyMember } from "../coinPurchase/coin.purchase.service.js";

const Decimal = Prisma.Decimal;
const MIN_TRANSFER_AMOUNT = 1;
const TRANSFER_FEE_RATE = new Decimal("0.01");
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RECENT_TRANSFER_LIMIT = 15;

const calculateTransferFee = (amount) =>
    amount.mul(TRANSFER_FEE_RATE).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

const normalizeRecipientEmail = (email) => {
    const normalized = String(email ?? "").trim().toLowerCase();
    if (!EMAIL_PATTERN.test(normalized)) {
        throw generateError("Enter a valid recipient email address", 400);
    }
    return normalized;
};

const findTransferRecipient = async (db, email, sender) => {
    const normalized = normalizeRecipientEmail(email);

    const recipient = await db.user.findFirst({
        where: { email: { equals: normalized, mode: "insensitive" } },
        select: {
            id: true,
            name: true,
            email: true,
            status: true,
            companyId: true,
            avatarUrl: true,
            company: {
                select: {
                    id: true,
                    name: true,
                    isPlatformAccount: true,
                },
            },
        },
    });

    if (!recipient || recipient.status !== "ACTIVE") {
        throw generateError("No active Bikia account found for this email", 404);
    }

    if (!recipient.company || recipient.company.isPlatformAccount) {
        throw generateError("This account cannot receive BAME transfers", 400);
    }

    if (recipient.companyId === sender.companyId) {
        throw generateError("You cannot transfer BAME to your own company wallet", 400);
    }

    return recipient;
};

const serializeTransfer = (transfer, walletId) => {
    const sent = transfer.fromWalletId === walletId;
    const counterpartyName = sent ? transfer.toUserName : transfer.fromUserName;
    const counterpartyCompany = sent ? transfer.toCompanyName : transfer.fromCompanyName;
    const amount = transfer.amount?.toString?.() ?? transfer.amount;
    const fee = transfer.feeAmount?.toString?.() ?? transfer.feeAmount ?? "0";

    return {
        id: transfer.id,
        direction: sent ? "sent" : "received",
        amount,
        feeAmount: fee,
        totalDebited: sent ? toDecimal(amount).plus(toDecimal(fee)).toFixed(2) : amount,
        counterpartyName,
        counterpartyCompany,
        counterpartyEmail: sent ? transfer.toUserEmail : (transfer.fromUserEmail || null),
        status: transfer.status,
        createdAt: transfer.createdAt,
    };
};

const lookupTransferRecipientService = async ({ email, userId, db = prisma }) => {
    const sender = await getActiveCompanyMember(db, userId);
    const recipient = await findTransferRecipient(db, email, sender);

    return {
        name: recipient.name,
        email: recipient.email,
        companyName: recipient.company?.name ?? null,
        avatarUrl: recipient.avatarUrl ?? null,
    };
};

const createWalletTransferService = async ({
    email,
    amount,
    idempotencyKey,
    userId,
    db = prisma,
}) => {
    const sender = await getActiveCompanyMember(db, userId);
    const recipient = await findTransferRecipient(db, email, sender);
    const normalizedAmount = normalizeAmount(amount);

    if (normalizedAmount.lessThan(toDecimal(MIN_TRANSFER_AMOUNT))) {
        throw generateError(`Minimum transfer amount is ${MIN_TRANSFER_AMOUNT} BAME`, 400);
    }

    const scopedKey = `${sender.id}:${String(idempotencyKey ?? "").trim() || `auto-${randomUUID()}`}`;

    const existing = await db.walletTransfer.findUnique({
        where: { idempotencyKey: scopedKey },
    });
    if (existing) {
        const wallet = await db.wallet.findUnique({
            where: { companyId: sender.companyId },
            select: { id: true },
        });
        return serializeTransfer(existing, wallet?.id ?? existing.fromWalletId);
    }

    const senderWallet = await db.wallet.findUnique({
        where: { companyId: sender.companyId },
        select: { id: true },
    });
    if (!senderWallet) {
        throw generateError("Company wallet not found", 404);
    }

    const amountString = normalizedAmount.toFixed(2);
    const fee = calculateTransferFee(normalizedAmount);
    const feeString = fee.toFixed(2);

    try {
        const transfer = await db.$transaction(async (tx) => {
            const { company: platformCompany } = await getPlatformWallet(tx);

            await debitAvailableWallet(tx, {
                companyId: sender.companyId,
                amount: normalizedAmount,
                type: "TRANSFER_SENT",
                idempotencyKey: `${scopedKey}:out`,
                description: `BAME transfer to ${recipient.name}`,
                actorUserId: sender.id,
            });

            if (fee.greaterThan(0)) {
                await debitAvailableWallet(tx, {
                    companyId: sender.companyId,
                    amount: fee,
                    type: "TRANSFER_FEE",
                    idempotencyKey: `${scopedKey}:fee`,
                    description: `Transfer fee for BAME transfer to ${recipient.name}`,
                    actorUserId: sender.id,
                });

                await creditAvailableWallet(tx, {
                    companyId: platformCompany.id,
                    amount: fee,
                    type: "TRANSFER_FEE",
                    idempotencyKey: `${scopedKey}:fee-income`,
                    description: "Transfer fee collected from company transfer",
                    actorUserId: sender.id,
                });
            }

            const recipientWalletAfter = await creditAvailableWallet(tx, {
                companyId: recipient.companyId,
                amount: normalizedAmount,
                type: "TRANSFER_RECEIVED",
                idempotencyKey: `${scopedKey}:in`,
                description: `BAME transfer from ${sender.name}`,
                actorUserId: sender.id,
                createIfMissing: true,
            });

            return tx.walletTransfer.create({
                data: {
                    idempotencyKey: scopedKey,
                    fromWalletId: senderWallet.id,
                    toWalletId: recipientWalletAfter.id,
                    fromCompanyId: sender.companyId,
                    toCompanyId: recipient.companyId,
                    fromUserId: sender.id,
                    toUserId: recipient.id,
                    fromUserName: sender.name,
                    toUserName: recipient.name,
                    fromCompanyName: sender.company?.name ?? "",
                    toCompanyName: recipient.company?.name ?? "",
                    fromUserEmail: sender.email,
                    toUserEmail: recipient.email,
                    amount: amountString,
                    feeAmount: feeString,
                    status: "COMPLETED",
                },
            });
        });

        return serializeTransfer(transfer, senderWallet.id);
    } catch (error) {
        if (error?.code === "P2002") {
            const replay = await db.walletTransfer.findUnique({
                where: { idempotencyKey: scopedKey },
            });
            if (replay) {
                return serializeTransfer(replay, senderWallet.id);
            }
        }
        throw error;
    }
};

const listWalletTransfersService = async ({ userId, db = prisma }) => {
    const user = await getActiveCompanyMember(db, userId, { allowPlatformAccount: true });

    const wallet = await db.wallet.findUnique({
        where: { companyId: user.companyId },
        select: { id: true },
    });

    if (!wallet) {
        return { transfers: [] };
    }

    const transfers = await db.walletTransfer.findMany({
        where: {
            OR: [{ fromWalletId: wallet.id }, { toWalletId: wallet.id }],
        },
        orderBy: { createdAt: "desc" },
        take: RECENT_TRANSFER_LIMIT,
    });

    return {
        transfers: transfers.map((transfer) => serializeTransfer(transfer, wallet.id)),
    };
};

export {
    createWalletTransferService,
    listWalletTransfersService,
    lookupTransferRecipientService,
};
