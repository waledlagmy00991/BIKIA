import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";
import { parseAmountEgp } from "../coinPurchase/coin.purchase.service.js";
import { settleCoinPurchaseSuccess } from "../coinPurchase/coin.purchase.settlement.service.js";
import { getIntegrationId, requiredValue } from "./paymob.service.js";
import { notifySiteAdmins } from "../../admin/admin.audit.service.js";
import { notifyUser } from "../../notifications/user.notification.service.js";

const HMAC_FIELDS = [
    "amount_cents",
    "created_at",
    "currency",
    "error_occured",
    "has_parent_transaction",
    "id",
    "integration_id",
    "is_3d_secure",
    "is_auth",
    "is_capture",
    "is_refunded",
    "is_standalone_payment",
    "is_voided",
    "order.id",
    "owner",
    "pending",
    "source_data.pan",
    "source_data.sub_type",
    "source_data.type",
    "success",
];

const readPath = (value, path) => path.split(".").reduce(
    (current, key) => current?.[key],
    value
);

const calculatePaymobHmac = (transaction, hmacSecret) => {
    const message = HMAC_FIELDS.map((field) => {
        const value = readPath(transaction, field);

        if (value === undefined || value === null) {
            throw generateError(`Paymob callback is missing signed field: ${field}`, 400);
        }

        return String(value);
    }).join("");

    return createHmac("sha512", hmacSecret).update(message).digest("hex");
};

const verifyPaymobHmac = (transaction, receivedHmac, hmacSecret) => {
    if (
        typeof receivedHmac !== "string" ||
        !/^[a-f0-9]{128}$/i.test(receivedHmac)
    ) {
        return false;
    }

    const expected = calculatePaymobHmac(transaction, hmacSecret);
    return timingSafeEqual(
        Buffer.from(expected, "hex"),
        Buffer.from(receivedHmac, "hex")
    );
};

const getSignedTransaction = (payload) => {
    if (payload?.type !== "TRANSACTION" || !payload?.obj || typeof payload.obj !== "object") {
        throw generateError("Unsupported Paymob callback payload", 400);
    }

    return payload.obj;
};

const getPurchaseByProviderOrder = (db, providerOrderId) => db.coinPurchase.findUnique({
    where: { providerOrderId },
});

const claimFailedPurchase = async (tx, purchase, providerTransactionId) => {
    if (purchase.status !== "PENDING") {
        if (purchase.providerTransactionId === providerTransactionId) {
            return { duplicate: true, status: purchase.status };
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
            status: "FAILED",
            providerTransactionId,
            failureReason: "PAYMENT_FAILED",
        },
    });

    if (claimed.count !== 1) {
        const current = await tx.coinPurchase.findUnique({
            where: { id: purchase.id },
        });

        if (current?.providerTransactionId === providerTransactionId) {
            return { duplicate: true, status: current.status };
        }

        throw generateError("Coin purchase has already been processed", 409);
    }

    return { duplicate: false, status: "FAILED" };
};

const toBool = (val) => {
    if (typeof val === "boolean") return val;
    if (val === "true") return true;
    if (val === "false") return false;
    return val;
};

const normalizePaymobQueryTransaction = (query = {}) => ({
    id: query.id,
    amount_cents: query.amount_cents !== undefined ? Number(query.amount_cents) : undefined,
    created_at: query.created_at,
    currency: query.currency,
    error_occured: toBool(query.error_occured),
    has_parent_transaction: toBool(query.has_parent_transaction),
    integration_id: query.integration_id !== undefined ? Number(query.integration_id) : undefined,
    is_3d_secure: toBool(query.is_3d_secure),
    is_auth: toBool(query.is_auth),
    is_capture: toBool(query.is_capture),
    is_refunded: toBool(query.is_refunded),
    is_standalone_payment: toBool(query.is_standalone_payment),
    is_voided: toBool(query.is_voided),
    order: {
        id: query["order.id"] ?? query.order,
        currency: query["order.currency"] ?? query.currency,
        paid_amount_cents: query["order.paid_amount_cents"] ?? query.paid_amount_cents,
    },
    owner: query.owner,
    pending: toBool(query.pending),
    source_data: {
        pan: query["source_data.pan"] ?? query.source_data?.pan ?? "",
        sub_type: query["source_data.sub_type"] ?? query.source_data?.sub_type ?? "",
        type: query["source_data.type"] ?? query.source_data?.type ?? "",
    },
    success: toBool(query.success),
});

const processPaymobWebhook = async ({
    payload,
    receivedHmac,
    db = prisma,
    env = process.env,
    source = "WEBHOOK",
}) => {
    const transaction = getSignedTransaction(payload);
    const hmacSecret = requiredValue(env, "PAYMOB_HMAC_SECRET");
    const integrationId = getIntegrationId(env);

    if (!verifyPaymobHmac(transaction, receivedHmac, hmacSecret)) {
        throw generateError("Invalid Paymob callback signature", 401);
    }

    if (Number(transaction.integration_id) !== integrationId) {
        throw generateError("Paymob callback integration does not match configuration", 400);
    }

    if (
        transaction.currency !== "EGP" ||
        (transaction.order.currency !== undefined && transaction.order.currency !== "EGP")
    ) {
        throw generateError("Paymob callback currency must be EGP", 400);
    }

    const providerOrderId = String(transaction.order.id);
    const providerTransactionId = String(transaction.id);

    if (!/^\d+$/.test(providerOrderId) || !/^\d+$/.test(providerTransactionId)) {
        throw generateError("Paymob callback has invalid provider references", 400);
    }

    if (transaction.pending === true) {
        return { processed: false, duplicate: false, status: "PENDING" };
    }

    const isPaid =
        transaction.success === true &&
        transaction.error_occured === false &&
        transaction.is_refunded === false;

    const amountCents = Number(transaction.amount_cents);
    const rawPaidAmount = transaction.order.paid_amount_cents ?? transaction.paid_amount_cents;
    const paidAmountCents =
        rawPaidAmount === undefined || rawPaidAmount === null
            ? (source === "REDIRECT_CALLBACK" ? amountCents : null)
            : Number(rawPaidAmount);

    if (
        !Number.isSafeInteger(amountCents) ||
        amountCents <= 0
    ) {
        throw generateError("Paymob callback does not contain a valid transaction amount", 400);
    }

    if (isPaid && rawPaidAmount !== undefined && rawPaidAmount !== null && (
        !Number.isSafeInteger(paidAmountCents) ||
        paidAmountCents <= 0 ||
        amountCents !== paidAmountCents
    )) {
        throw generateError("Paymob callback does not contain a valid paid amount", 400);
    }

    if (!isPaid && transaction.success !== false && transaction.error_occured !== true) {
        throw generateError("Paymob callback is neither a successful nor a failed payment", 400);
    }

    const paidAt = transaction.created_at ? new Date(transaction.created_at) : new Date();
    if (Number.isNaN(paidAt.getTime())) {
        throw generateError("Paymob callback has an invalid transaction timestamp", 400);
    }

    if (!isPaid) {
        return db.$transaction(async (tx) => {
            const purchase = await getPurchaseByProviderOrder(tx, providerOrderId);

            if (!purchase) {
                throw generateError("Coin purchase not found for Paymob callback", 404);
            }

            if (parseAmountEgp(purchase.amountEgp.toString()).piasters !== amountCents) {
                throw generateError("Paymob callback amount does not match the purchase", 400);
            }

            const result = await claimFailedPurchase(tx, purchase, providerTransactionId);
            if (!result.duplicate) {
                await notifyUser(tx, purchase.purchasedById, {
                    eventKey: `coin-purchase-failed:${purchase.id}`,
                    type: "WALLET_PAYMENT_FAILED",
                    message: "Your SPX purchase could not be completed.",
                    resourceType: "CoinPurchase",
                    resourceId: purchase.id,
                });
                await notifySiteAdmins(tx, {
                    eventKey: `coin-purchase-failed:${purchase.id}`,
                    type: "COIN_PURCHASE_FAILED",
                    message: "An SPX purchase was declined by Paymob.",
                    resourceType: "CoinPurchase",
                    resourceId: purchase.id,
                    payload: { reason: "PAYMENT_FAILED" },
                });
            }

            return {
                processed: !result.duplicate,
                duplicate: result.duplicate,
                status: result.status,
            };
        });
    }

    return db.$transaction(async (tx) => {
        const purchase = await getPurchaseByProviderOrder(tx, providerOrderId);

        if (!purchase) {
            throw generateError("Coin purchase not found for Paymob callback", 404);
        }

        if (parseAmountEgp(purchase.amountEgp.toString()).piasters !== amountCents) {
            throw generateError("Paymob callback amount does not match the purchase", 400);
        }

        return settleCoinPurchaseSuccess({
            tx,
            purchase,
            providerTransactionId,
            paidAt,
            description: "SPX credit from Paymob card payment",
            env,
        });
    });
};

export {
    HMAC_FIELDS,
    calculatePaymobHmac,
    getSignedTransaction,
    normalizePaymobQueryTransaction,
    processPaymobWebhook,
    verifyPaymobHmac,
};
