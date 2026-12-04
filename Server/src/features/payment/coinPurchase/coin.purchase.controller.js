import asyncWrapper from "../../../middlewares/async.wrapper.js";
import {
    createCoinPurchaseService,
    getCoinPurchaseStatusService,
    getCompanyWalletSummaryService,
} from "./coin.purchase.service.js";

const createCoinPurchaseController = asyncWrapper(async (req, res) => {
    const purchase = await createCoinPurchaseService({
        amountEgp: req.body.amountEgp,
        userId: req.userData.userId,
    });

    return res.status(201).json({
        success: true,
        message: "Payment checkout created successfully",
        data: purchase,
    });
});

const getCoinPurchaseStatusController = asyncWrapper(async (req, res) => {
    const purchase = await getCoinPurchaseStatusService({
        purchaseId: req.params.id,
        userId: req.userData.userId,
    });

    return res.status(200).json({
        success: true,
        data: purchase,
    });
});

const getCompanyWalletSummaryController = asyncWrapper(async (req, res) => {
    const wallet = await getCompanyWalletSummaryService({
        userId: req.userData.userId,
    });

    return res.status(200).json({
        success: true,
        data: wallet,
    });
});

export {
    createCoinPurchaseController,
    getCoinPurchaseStatusController,
    getCompanyWalletSummaryController,
};
