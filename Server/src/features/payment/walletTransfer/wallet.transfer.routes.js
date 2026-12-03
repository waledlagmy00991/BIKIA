import { Router } from "express";
import allowedTo from "../../../middlewares/allowed.to.js";
import { verifyAccessToken } from "../../../middlewares/verify.tokens.js";
import validateSchema from "../../../middlewares/validate.schema.js";
import createWalletTransferSchema from "./wallet.transfer.validator.js";
import {
    createWalletTransferController,
    listWalletTransfersController,
    lookupTransferRecipientController,
} from "./wallet.transfer.controller.js";

const router = Router();
const authorizedRoles = ["OWNER", "ADMIN", "BUYER"];

router.use(verifyAccessToken);
router.use(allowedTo(...authorizedRoles));

router.get("/lookup", lookupTransferRecipientController);
router.get("/", listWalletTransfersController);
router.post("/", validateSchema(createWalletTransferSchema), createWalletTransferController);

export default router;
