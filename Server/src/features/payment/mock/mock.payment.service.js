import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";
import { getActiveCompanyMember } from "../coinPurchase/coin.purchase.service.js";
import { settleCoinPurchaseSuccess } from "../coinPurchase/coin.purchase.settlement.service.js";
import { ensureMockPaymentMode } from "./mock.payment.config.js";
import { notifyUser } from "../../notifications/user.notification.service.js";

const MOCK_PAYMENT_ROLES = ["OWNER", "ADMIN", "BUYER", "SELLER"];
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const simulateMockPaymentService = async ({
    purchaseId,
    outcome,
    userId,
    db = prisma,
    env = process.env,
}) => {
    ensureMockPaymentMode(env);

    if (typeof purchaseId !== "string" || !UUID_PATTERN.test(purchaseId)) {
        throw generateError("A valid coin purchase ID is required", 400);
    }

    if (outcome !== "success" && outcome !== "failure") {
        throw generateError("Outcome must be success or failure", 400);
    }

    const user = await getActiveCompanyMember(db, userId);

    return db.$transaction(async (tx) => {
        const purchase = await tx.coinPurchase.findUnique({
            where: { id: purchaseId },
        });

        if (!purchase) {
            throw generateError("Coin purchase not found", 404);
        }

        if (
            purchase.companyId !== user.companyId ||
            purchase.purchasedById !== user.id
        ) {
            throw generateError("Coin purchase not found", 404);
        }

        if (purchase.paymentProvider !== "MOCK") {
            throw generateError("Only mock purchases can be confirmed in mock mode", 409);
        }

        const mockTransactionId = `mock:${purchase.id}:${outcome}`;

        if (purchase.status !== "PENDING") {
            if (
                (purchase.status === "PAID" && outcome === "success" &&
                    purchase.providerTransactionId === mockTransactionId) ||
                (purchase.status === "FAILED" && outcome === "failure" &&
                    purchase.providerTransactionId === mockTransactionId)
            ) {
                return {
                    processed: false,
                    duplicate: true,
                    status: purchase.status,
                };
            }

            throw generateError("Coin purchase has already been processed", 409);
        }

        if (outcome === "success") {
            return settleCoinPurchaseSuccess({
                tx,
                purchase,
                providerTransactionId: mockTransactionId,
                description: "SPX credit from development mock payment",
                env,
            });
        }

        const claimed = await tx.coinPurchase.updateMany({
            where: {
                id: purchase.id,
                status: "PENDING",
                providerTransactionId: null,
            },
            data: {
                status: "FAILED",
                providerTransactionId: mockTransactionId,
                failureReason: "MOCK_PAYMENT_FAILED",
            },
        });

        if (claimed.count !== 1) {
            const current = await tx.coinPurchase.findUnique({
                where: { id: purchase.id },
            });

            if (
                current?.status === "FAILED" &&
                current.providerTransactionId === mockTransactionId
            ) {
                return { processed: false, duplicate: true, status: "FAILED" };
            }

            throw generateError("Coin purchase has already been processed", 409);
        }

        await notifyUser(tx, user.id, {
            eventKey: `coin-purchase-failed:${purchase.id}`,
            type: "WALLET_PAYMENT_FAILED",
            message: "Your SPX purchase could not be completed.",
            resourceType: "CoinPurchase",
            resourceId: purchase.id,
        });

        return { processed: true, duplicate: false, status: "FAILED" };
    });
};

export {
    MOCK_PAYMENT_ROLES,
    simulateMockPaymentService,
};
