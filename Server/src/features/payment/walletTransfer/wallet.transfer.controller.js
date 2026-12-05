import asyncWrapper from "../../../middlewares/async.wrapper.js";
import {
    createWalletTransferService,
    listWalletTransfersService,
    lookupTransferRecipientService,
} from "./wallet.transfer.service.js";

const lookupTransferRecipientController = asyncWrapper(async (req, res) => {
    const recipient = await lookupTransferRecipientService({
        email: req.query.email,
        userId: req.userData.userId,
    });

    return res.status(200).json({
        success: true,
        data: recipient,
    });
});

const createWalletTransferController = asyncWrapper(async (req, res) => {
    const transfer = await createWalletTransferService({
        email: req.body.email,
        amount: req.body.amount,
        idempotencyKey: req.body.idempotencyKey,
        userId: req.userData.userId,
    });

    return res.status(201).json({
        success: true,
        message: "BAME transfer completed successfully",
        data: transfer,
    });
});

const listWalletTransfersController = asyncWrapper(async (req, res) => {
    const result = await listWalletTransfersService({
        userId: req.userData.userId,
    });

    return res.status(200).json({
        success: true,
        data: result,
    });
});

export {
    createWalletTransferController,
    listWalletTransfersController,
    lookupTransferRecipientController,
};
