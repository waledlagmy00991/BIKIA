import { Router } from "express";
import asyncWrapper from "../../middlewares/async.wrapper.js";
import { trackShipment } from "./shipping.tracking.service.js";

const router = Router();

router.get(
    "/track/:token",
    asyncWrapper(async (req, res) => {
        const data = await trackShipment({ token: req.params.token });
        res.status(200).json({ success: true, data });
    }),
);

export default router;
