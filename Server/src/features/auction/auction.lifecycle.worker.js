import { runAuctionLifecycle } from "./auction.lifecycle.service.js";

const startAuctionLifecycleWorker = ({
    intervalMs = 15_000,
    logger = console,
} = {}) => {
    let running = false;

    const processDueWork = async () => {
        if (running) {
            return;
        }

        running = true;
        try {
            await runAuctionLifecycle();
        } catch (error) {
            logger.error("Auction lifecycle worker failed", error);
        } finally {
            running = false;
        }
    };

    // void processDueWork();
    // const timer = setInterval(() => {
    //     void processDueWork();
    // }, intervalMs);
    // timer.unref();

    // return () => clearInterval(timer);
};

export { startAuctionLifecycleWorker };
