import { Router } from "express";
import createInvitationController from "./makeInvitation/invitationController.js";
import invitationSchema from "./makeInvitation/invitationValidator.js";
import { verifyAccessToken } from "../../middlewares/verifyTokens.js";
import validateSchema from "../../middlewares/validateSchema.js";

import acceptInvitationController from "./accept/acceptInvitationController.js";

import completeInvitationController from "./complete/completeInvitationController.js";
import completeInvitationSchema from "./complete/completeInvitationValidator.js";


import allowedTo from "../../middlewares/allowedTo.js";


const router = Router();

router.post(
    "/",

    verifyAccessToken,
    allowedTo('OWNER', 'ADMIN'),
    validateSchema(invitationSchema),
    createInvitationController
);

// accept invitation 
router.post(
    "/accept",
    acceptInvitationController
);

// complete invitation 
router.post(
    "/complete",
    validateSchema(completeInvitationSchema),
    completeInvitationController
);

//resend invitation 

router.post(
    "/resend",
    verifyAccessToken,
    allowedTo('OWNER', 'ADMIN'),
    // validateSchema(resendInvitationSchema),
    createInvitationController
);

export default router;