
import dotenv from 'dotenv';
import { createServer } from 'node:http';
import app from './app.js';
import { initSocket } from './socket/index.js';
import { connectDB } from './config/db.js';
import { startAuctionLifecycleWorker } from './features/auction/auction.lifecycle.worker.js';

dotenv.config();

const PORT = process.env.PORT || 3000;

const start = async () => {
    await connectDB();
    startAuctionLifecycleWorker();

    const httpServer = createServer(app);
    initSocket(httpServer);

    httpServer.listen(PORT, () => {
        console.log(`Server is running on port ${PORT}`);
    });
};

start();
