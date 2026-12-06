import { Router } from "express";
import { platformStatsController } from "./platform.stats.controller.js";

const router = Router();

router.get("/", platformStatsController);

export default router;
