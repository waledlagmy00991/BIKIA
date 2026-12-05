import { createServer } from "node:http";
import dotenv from 'dotenv';
import app from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { startAuctionLifecycleWorker } from './features/auction/auction.lifecycle.worker.js';
import { initChatSockets } from './socket/chat.socket.js';

dotenv.config();

const PORT = process.env.PORT || 3000;

const start = async () => {
    await connectDB();
    startAuctionLifecycleWorker();

    const server = createServer(app);
    initChatSockets(server);

    server.listen(PORT, () => {
        console.log(`Server is running on port ${PORT}`);
    });

    const shutdown = async () => {
        try {
            server.close();
            await disconnectDB();
        } finally {
            process.exit(0);
        }
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
};

start();
