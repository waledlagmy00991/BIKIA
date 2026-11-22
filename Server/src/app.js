
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import ratelimiter from 'express-rate-limit';
import cookieParser from 'cookie-parser';
import authRouter from './features/auth/authRoutes.js';
import invitationRoutes from './features/invitation/invitationRoutes.js';
import listingRoutes from './features/Listing/listingRoutes.js';
import purchaseRequestRoutes from './features/purchaseRequest/purchaseRequestRoutes.js';

import listingRoutes from './features/Listing/listingRoutes.js';
import purchaseRequestRoutes from './features/purchaseRequest/purchaseRequestRoutes.js';

dotenv.config();

const app = express();

app.use(
    ratelimiter({
        windowMs: 15 * 60 * 1000,
        max: 100,
        standardHeaders: true,
        legacyHeaders: false,
    })
);

app.use(
    cors({
        origin: process.env.CLIENT_URL,
        credentials: true,
    })
);
app.use(cookieParser())
app.use(express.json());

app.get('/api/health', (req, res) => {
    res.json({ message: 'Hello World!', });
});

// Routes
app.use('/api/auth', authRouter);
app.use('/api/invitations', invitationRoutes);
app.use('/api/listings', listingRoutes);
app.use('/api/purchase-requests', purchaseRequestRoutes);





// 404 Handler
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: 'Page not found',
    });
});

// Global Error Handler
app.use((err, req, res, next) => {
    console.error(err.stack);

    res.status(err.status || 500).json({
        success: false,
        message: err.message || 'Internal Server Error',
        status: err.status || 500,
    });
});

app.use('/api/listings', listingRoutes);

app.use('/api/purchase-requests', purchaseRequestRoutes);

export default app;
