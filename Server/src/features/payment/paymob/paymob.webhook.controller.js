import asyncWrapper from "../../../middlewares/async.wrapper.js";
import { normalizePaymobQueryTransaction, processPaymobWebhook } from "./paymob.webhook.service.js";

const getReceivedHmac = (req) => {
    const queryHmac = req.query?.hmac;
    const bodyHmac = req.body?.hmac;

    if (typeof queryHmac === "string") {
        return queryHmac;
    }

    return typeof bodyHmac === "string" ? bodyHmac : undefined;
};

const paymobWebhookController = asyncWrapper(async (req, res) => {
    const result = await processPaymobWebhook({
        payload: req.body,
        receivedHmac: getReceivedHmac(req),
    });

    return res.status(200).json({
        success: true,
        ...result,
    });
});

const paymobRedirectCallbackController = async (req, res) => {
    const clientUrl = (process.env.CLIENT_URL || "http://localhost:3001").replace(/\/+$/, "");
    const redirectTarget = new URL(`${clientUrl}/dashboard`);
    redirectTarget.searchParams.set("section", "wallet");

    try {
        const transaction = normalizePaymobQueryTransaction(req.query);
        const result = await processPaymobWebhook({
            payload: { type: "TRANSACTION", obj: transaction },
            receivedHmac: typeof req.query?.hmac === "string" ? req.query.hmac : undefined,
            source: "REDIRECT_CALLBACK",
        });

        redirectTarget.searchParams.set("paymentStatus", result.status || "PAID");
        if (transaction.order?.id) {
            redirectTarget.searchParams.set("providerOrderId", String(transaction.order.id));
        }
    } catch (error) {
        redirectTarget.searchParams.set("paymentStatus", "FAILED");
        if (error?.message) {
            redirectTarget.searchParams.set("paymentError", error.message);
        }
    }

    return res.redirect(302, redirectTarget.toString());
};

export { paymobRedirectCallbackController };
export default paymobWebhookController;
