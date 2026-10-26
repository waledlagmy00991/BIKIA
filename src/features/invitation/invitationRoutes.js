import { Router } from "express";
import { createInvitationController } from "./invitationController.js";
import { invitationSchema } from "./invitationValidator.js";

import { authMiddleware } from "../../middlewares/authMiddleware.js";
import authorizationMiddleware  from "../../middlewares/authorizationMiddleware.js";
import { validateMiddleware } from "../../middlewares/validateMiddleware.js";

import { acceptInvitationController } from "./accept/acceptInvitationController.js";
import { acceptInvitationSchema } from "./accept/acceptInvitationValidator.js";

import { completeInvitationController } from "./complete/completeInvitationController.js";
import { completeInvitationSchema } from "./complete/completeInvitationValidator.js";


import { resendInvitationController } from "./resendInvitation/resendInvitationController.js";
import { resendInvitationSchema } from "./resendInvitation/resendInvitationValidator.js";


const router = Router();

router.post(
  "/",
  authMiddleware,
  authorizationMiddleware("OWNER", "ADMIN"),
  validateMiddleware(invitationSchema),
  createInvitationController
);

// accept invitation 
router.post(
    "/accept",
    validateMiddleware(acceptInvitationSchema),
    acceptInvitationController
);

// complete invitation 
router.post(
    "/complete",
    validateMiddleware(completeInvitationSchema),
    completeInvitationController
);

//resend invitation 

router.post(
    "/resend",
    authMiddleware,
    authorizationMiddleware("OWNER", "ADMIN"),
    validateMiddleware(resendInvitationSchema),
    resendInvitationController
);

export { router as invitationRoutes };