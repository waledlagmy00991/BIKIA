
import dotenv from 'dotenv';
import { pathToFileURL } from 'node:url';
import app from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { startAuctionLifecycleWorker } from './features/auction/auction.lifecycle.worker.js';

dotenv.config();

const PORT = process.env.PORT || 3000;

const startServer = async ({
    application = app,
    connectDatabase = connectDB,
    disconnectDatabase = disconnectDB,
    startWorker = startAuctionLifecycleWorker,
    signals = process,
    port = PORT,
    logger = console,
} = {}) => {
    await connectDatabase();

    let stopWorker;
    let server;
    try {
        stopWorker = startWorker();
        server = application.listen(port, () => {
            logger.log(`Server is running on port ${port}`);
        });
    } catch (error) {
        try {
            await stopWorker?.();
        } catch (cleanupError) {
            logger.error('Worker startup cleanup failed', cleanupError);
        }
        try {
            await disconnectDatabase();
        } catch (cleanupError) {
            logger.error('Database startup cleanup failed', cleanupError);
        }
        throw error;
    }

    let shutdownPromise;
    const shutdown = (signal) => {
        if (shutdownPromise) {
            return shutdownPromise;
        }

        logger.log(`Received ${signal}; shutting down.`);
        let workerStop;
        try {
            workerStop = Promise.resolve(stopWorker());
        } catch (error) {
            workerStop = Promise.reject(error);
        }
        const serverClose = new Promise((resolve, reject) => {
            server.close((error) => {
                if (error) {
                    reject(error);
                } else {
                    resolve();
                }
            });
        });

        shutdownPromise = (async () => {
            const results = await Promise.allSettled([workerStop, serverClose]);
            let failed = false;
            for (const result of results) {
                if (result.status === 'rejected') {
                    failed = true;
                    logger.error('Server shutdown step failed', result.reason);
                }
            }
            try {
                await disconnectDatabase();
            } catch (error) {
                failed = true;
                logger.error('Database disconnect failed during shutdown', error);
            }
            if (failed) {
                signals.exitCode = 1;
            }
        })();

        return shutdownPromise;
    };

    const handleSignal = (signal) => {
        void shutdown(signal).catch((error) => {
            logger.error('Server shutdown failed', error);
            signals.exitCode = 1;
        });
    };

    signals.once('SIGTERM', () => handleSignal('SIGTERM'));
    signals.once('SIGINT', () => handleSignal('SIGINT'));

    return { server, shutdown };
};

const isDirectExecution = process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
    void startServer().catch((error) => {
        console.error('Server startup failed', error);
        process.exitCode = 1;
    });
}

export { startServer };
