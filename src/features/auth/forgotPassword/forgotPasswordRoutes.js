import { Router } from "express";
import { forgotPasswordController } from "./forgotPasswordController.js";

const router = Router();

router.post("/forgot-password", forgotPasswordController);

export default router;
