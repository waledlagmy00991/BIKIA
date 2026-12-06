import asyncWrapper from "../../middlewares/async.wrapper.js";
import { getPlatformStats } from "./platform.stats.service.js";

const platformStatsController = asyncWrapper(async (req, res) => {
    const data = await getPlatformStats();
    res.set("Cache-Control", "public, max-age=60");
    res.status(200).json({ success: true, data });
});

export { platformStatsController };
