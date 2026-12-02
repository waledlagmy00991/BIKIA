import { Router } from "express";
import allowedTo from "../../../middlewares/allowed.to.js";
import asyncWrapper from "../../../middlewares/async.wrapper.js";
import { verifyAccessToken } from "../../../middlewares/verify.tokens.js";
import validateSchema from "../../../middlewares/validate.schema.js";
import {
    MOCK_PAYMENT_ROLES,
    simulateMockPaymentService,
} from "./mock.payment.service.js";
import { isMockPaymentMode } from "./mock.payment.config.js";
import mockPaymentSchema from "./mock.payment.validator.js";

const createMockPaymentRouter = ({ env = process.env, db } = {}) => {
    const router = Router();

    router.post(
        "/:purchaseId",
        (req, res, next) => {
            if (!isMockPaymentMode(env)) {
                return res.status(404).json({
                    success: false,
                    message: "Page not found",
                });
            }

            return next();
        },
        verifyAccessToken,
        allowedTo(...MOCK_PAYMENT_ROLES),
        validateSchema(mockPaymentSchema),
        asyncWrapper(async (req, res) => {
            const result = await simulateMockPaymentService({
                purchaseId: req.params.purchaseId,
                outcome: req.body.outcome,
                userId: req.userData.userId,
                db,
                env,
            });

            return res.status(200).json({
                success: true,
                data: result,
            });
        })
    );

    return router;
};

export default createMockPaymentRouter;
