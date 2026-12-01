import asyncWrapper from "../../../middlewares/async.wrapper.js";
import { processPaymobWebhook } from "./paymob.webhook.service.js";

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

export default paymobWebhookController;
