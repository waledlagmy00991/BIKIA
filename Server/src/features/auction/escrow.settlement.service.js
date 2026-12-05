import { Prisma } from "../../generated/prisma/client.ts";
import generateError from "../../utils/generate.error.js";
import { getPlatformWallet } from "./platform.company.service.js";
import {
    changeLockedBalance,
    creditAvailableWallet,
} from "./wallet.ledger.service.js";
import { sameMoney, toDecimal } from "./money.js";

const Decimal = Prisma.Decimal;
const PLATFORM_FEE_RATE = new Decimal("0.1");

const splitEscrowAmount = (amount) => {
    const total = toDecimal(amount);
    const fee = total.mul(PLATFORM_FEE_RATE).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    return { total, fee, sellerAmount: total.minus(fee) };
};

const settleEscrowToSeller = async (tx, {
    order,
    actorUserId,
    keyPrefix = `order:${order.id}`,
}) => {
    if (!sameMoney(order.amount, order.escrowAmount)) {
        throw generateError("Order total and locked escrow amount do not match", 409);
    }

    const { wallet: platformWallet, company: platformCompany } = await getPlatformWallet(tx);
    const { total, fee, sellerAmount } = splitEscrowAmount(order.amount);

    await changeLockedBalance(tx, {
        walletId: platformWallet.id,
        amount: total,
        direction: "DECREASE",
        type: "ESCROW_RELEASE",
        idempotencyKey: `${keyPrefix}:escrow-release`,
        description: "Release order escrow",
        ...(actorUserId && { actorUserId }),
        orderId: order.id,
    });

    await creditAvailableWallet(tx, {
        companyId: order.sellerCompanyId,
        amount: sellerAmount,
        type: "ESCROW_RELEASE",
        idempotencyKey: `${keyPrefix}:seller-credit`,
        description: "Order proceeds released from escrow",
        ...(actorUserId && { actorUserId }),
        orderId: order.id,
        createIfMissing: true,
    });

    if (fee.greaterThan(0)) {
        await creditAvailableWallet(tx, {
            companyId: platformCompany.id,
            amount: fee,
            type: "PLATFORM_FEE",
            idempotencyKey: `${keyPrefix}:platform-fee`,
            description: "Platform commission on order",
            ...(actorUserId && { actorUserId }),
            orderId: order.id,
        });
    }

    return { total, fee, sellerAmount };
};

export { PLATFORM_FEE_RATE, settleEscrowToSeller, splitEscrowAmount };
