import { Router} from "express";
import {authMiddleware} from "../../../middlewares/authMiddleware.js";
import { meController } from "./meController.js";


const router = Router();

router.get("/me" , authMiddleware , meController)

export { router as meRoutes };