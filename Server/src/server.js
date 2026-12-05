
import dotenv from 'dotenv';
import app from './app.js';
import { connectDB } from './config/db.js';
import { startAuctionLifecycleWorker } from './features/auction/auction.lifecycle.worker.js';

dotenv.config();

const PORT = process.env.PORT || 3000;

const start = async () => {
    await connectDB();
    startAuctionLifecycleWorker();

    app.listen(PORT, () => {
        console.log(`Server is running on port ${PORT}`);
    });
};

start();
