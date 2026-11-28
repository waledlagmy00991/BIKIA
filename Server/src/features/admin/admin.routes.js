
import { Router } from "express";

import materialCategoryRoutes from "./category/material.category.routes.js";

import { verifyAccessToken } from "../../middlewares/verify.tokens.js";
import allowedTo from "../../middlewares/allowed.to.js";
const router = Router();

// router.use(verifyAccessToken, allowedTo("SITE_ADMIN"));

router.use("/categories", materialCategoryRoutes);



export default router;
