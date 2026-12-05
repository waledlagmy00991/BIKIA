import asyncWrapper from "../../middlewares/async.wrapper.js";
import generateError from "../../utils/generate.error.js";
import {
    getConversation,
    listConversations,
    sendChatMessage,
} from "./chat.service.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const requireOrderId = (value) => {
    if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
        throw generateError("orderId must be a valid UUID", 400);
    }
    return value;
};

const listConversationsController = asyncWrapper(async (req, res) => {
    const data = await listConversations({ userId: req.userData.userId });
    res.status(200).json({ success: true, data });
});

const getConversationController = asyncWrapper(async (req, res) => {
    const data = await getConversation({
        orderId: requireOrderId(req.params.orderId),
        userId: req.userData.userId,
    });
    res.status(200).json({ success: true, data });
});

const sendChatMessageController = asyncWrapper(async (req, res) => {
    const data = await sendChatMessage({
        orderId: requireOrderId(req.params.orderId),
        userId: req.userData.userId,
        body: req.body.body,
    });
    res.status(201).json({ success: true, data });
});

export {
    getConversationController,
    listConversationsController,
    sendChatMessageController,
};
