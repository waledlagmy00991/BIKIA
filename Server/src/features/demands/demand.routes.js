import { Router } from "express";
import asyncWrapper from "../../middlewares/async.wrapper.js";
import { verifyAccessToken } from "../../middlewares/verify.tokens.js";
import { extractDemandEntities } from "./demand.extract.js";
import { createDemandAlertService } from "./demand.service.js";

const router = Router();

// Probe endpoint used by the chatbot's DemandAlerts.available() check
router.options("/", (req, res) => {
  res.setHeader("Allow", "OPTIONS, POST");
  return res.status(204).end();
});

// Extract clean material name + optional location/condition from a natural-language search query
router.get(
  "/parse",
  asyncWrapper(async (req, res) => {
    const q = String(req.query.q ?? "").trim();
    const parsed = await extractDemandEntities(q);
    return res.status(200).json({
      success: true,
      data: parsed,
    });
  })
);

router.post(
  "/",
  verifyAccessToken,
  asyncWrapper(async (req, res) => {
    const result = await createDemandAlertService({
      userId: req.userData.userId,
      companyId: req.userData.companyId ?? null,
      payload: req.body ?? {},
    });

    return res.status(201).json({
      success: true,
      message: "Demand alert registered successfully",
      data: result,
    });
  })
);

export default router;
