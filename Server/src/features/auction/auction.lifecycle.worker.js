import { runAuctionLifecycle } from "./auction.lifecycle.service.js";

let activeWorkerStop = null;

const logWorkerError = (logger, message, error) => {
    try {
        logger.error(message, error);
    } catch (loggingError) {
        console.error("Auction lifecycle worker error logging failed", loggingError, error);
    }
};

const startAuctionLifecycleWorker = ({
    intervalMs = 15_000,
    logger = console,
    runLifecycle = runAuctionLifecycle,
    setIntervalFn = setInterval,
    clearIntervalFn = clearInterval,
} = {}) => {
    if (activeWorkerStop) {
        return activeWorkerStop;
    }

    let runningPromise = null;
    let stopped = false;
    let stopPromise = null;

    const processDueWork = () => {
        if (stopped) {
            return Promise.resolve();
        }
        if (runningPromise) {
            return runningPromise;
        }

        runningPromise = Promise.resolve()
            .then(() => stopped ? undefined : runLifecycle({ logger }))
            .catch((error) => {
                logWorkerError(logger, "Auction lifecycle worker failed", error);
            })
            .finally(() => {
                runningPromise = null;
            });

        return runningPromise;
    };

    const timer = setIntervalFn(() => {
        void processDueWork().catch((error) => {
            logWorkerError(logger, "Auction lifecycle worker failed", error);
        });
    }, intervalMs);
    if (timer && typeof timer.unref === "function") {
        timer.unref();
    }

    const stop = () => {
        if (stopPromise) {
            return stopPromise;
        }

        stopped = true;
        clearIntervalFn(timer);
        const inFlight = runningPromise || Promise.resolve();
        stopPromise = inFlight.then(() => {
            if (activeWorkerStop === stop) {
                activeWorkerStop = null;
            }
        });
        return stopPromise;
    };

    activeWorkerStop = stop;
    void processDueWork().catch((error) => {
        logWorkerError(logger, "Auction lifecycle worker failed", error);
    });

    return stop;
};

export { startAuctionLifecycleWorker };
