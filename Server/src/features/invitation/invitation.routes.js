import { Router } from "express";
import createInvitationController from "./makeInvitation/invitation.controller.js";
import invitationSchema from "./makeInvitation/invitation.validator.js";
import { verifyAccessToken } from "../../middlewares/verify.tokens.js";
import validateSchema from "../../middlewares/validate.schema.js";

import acceptInvitationController from "./accept/accept.invitation.controller.js";

import completeInvitationController from "./complete/complete.invitation.controller.js";
import completeInvitationSchema from "./complete/complete.invitation.validator.js";


import allowedTo from "../../middlewares/allowed.to.js";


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