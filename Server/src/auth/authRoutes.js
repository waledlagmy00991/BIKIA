import express from "express";
import registerController from "./register/registerController.js";
import logout from "./logout.js";
import generateAccessToken from "../middlewares/generateAccessTokenFromRefreshToken.js";
 import { verifyMailToken } from "../middlewares/verifyTokens.js";
const router = express.Router();

router.post('/register', registerController);
router.post('/logout', logout);
router.post('/refresh-token', generateAccessToken);
router.get('/verify-mail', verifyMailToken);




export default router;