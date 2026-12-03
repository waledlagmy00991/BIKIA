import { Router } from "express";
import allowedTo from "../../../middlewares/allowed.to.js";
import { verifyAccessToken } from "../../../middlewares/verify.tokens.js";
import validateSchema from "../../../middlewares/validate.schema.js";
import createCoinPurchaseSchema from "./coin.purchase.validator.js";
import {
    createCoinPurchaseController,
    getCoinPurchaseStatusController,
    getCompanyWalletSummaryController,
} from "./coin.purchase.controller.js";

const router = Router();
const authorizedRoles = ["OWNER", "ADMIN", "BUYER"];

router.use(verifyAccessToken);

router.get(
    "/wallet",
    allowedTo(...authorizedRoles, "SITE_ADMIN"),
    getCompanyWalletSummaryController
);

router.use(allowedTo(...authorizedRoles));

router.post(
    "/",
    validateSchema(createCoinPurchaseSchema),
    createCoinPurchaseController
);

router.get("/:id", getCoinPurchaseStatusController);

export default router;
