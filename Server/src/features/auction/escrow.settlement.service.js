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

const splitEscrowAmount = (amount, shippingFee = 0) => {
    const total = toDecimal(amount);
    const shipping = toDecimal(shippingFee ?? 0);
    const product = total.minus(shipping);
    const fee = product.greaterThan(0)
        ? product.mul(PLATFORM_FEE_RATE).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
        : new Decimal(0);
    const sellerAmount = product.minus(fee);
    return { total, fee, sellerAmount, shippingFee: shipping, platformAmount: total.minus(sellerAmount) };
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
    const { total, fee, sellerAmount, platformAmount } = splitEscrowAmount(order.amount, order.shippingFee);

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

    if (platformAmount.greaterThan(0)) {
        await creditAvailableWallet(tx, {
            companyId: platformCompany.id,
            amount: platformAmount,
            type: "PLATFORM_FEE",
            idempotencyKey: `${keyPrefix}:platform-fee`,
            description: "Platform commission and shipping fee on order",
            ...(actorUserId && { actorUserId }),
            orderId: order.id,
        });
    }

    return { total, fee, sellerAmount, shippingFee: order.shippingFee ?? 0 };
};

export { PLATFORM_FEE_RATE, settleEscrowToSeller, splitEscrowAmount };
