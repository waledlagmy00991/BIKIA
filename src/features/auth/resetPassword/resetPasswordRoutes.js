
import { Router } from "express";
import { resetPasswordController } from "./resetPasswordController.js";

const router = Router();

router.post(
    "/reset-password/:token",
    resetPasswordController
);

export default router;
