import express from "express";
import { createAuctionController } from "./auction.controller.js";
import upload from "../../middlewares/upload.middleware.js";
import allowedTo from "../../middlewares/allowed.to.js";

const router = express.Router();

router.post(
    "/",
    allowedTo("OWNER", "ADMIN", "SELLER"),
    upload.fields([
        { name: "images", maxCount: 10 },
        { name: "videos", maxCount: 5 },
    ]),
    createAuctionController
);

export default router;