import { Router } from "express";
import { loginController } from "./loginController.js";
import { loginSchema } from "./loginValidator.js";
import { validateMiddleware } from "../../../middlewares/validateMiddleware.js";


const router = Router();


router.post("/login" ,
      validateMiddleware(loginSchema),
      loginController)

export { router as loginRoutes };