import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import cookieParser from 'cookie-parser';
import ratelimiter from 'express-rate-limit';

import authRouter from './features/auth/auth.routes.js';
import auctionRoutes from './features/auction/auction.routes.js';
import orderRoutes from './features/auction/order.routes.js';
import listingRoutes from './features/Listing/listing.routes.js';
import invitationRoutes from './features/invitation/invitation.routes.js';
import purchaseRequestRoutes from './features/purchaseRequest/purchase.request.routes.js';
import adminRoutes from './features/admin/admin.routes.js';
import userRoutes from './features/users/user.routes.js';
import coinPurchaseRoutes from './features/payment/coinPurchase/coin.purchase.routes.js';
import paymobRoutes from './features/payment/paymob/paymob.routes.js';
import createMockPaymentRouter from './features/payment/mock/mock.payment.routes.js';
import supportRoutes from './features/support/support.routes.js';
import notificationRoutes from './features/notifications/notification.routes.js';
dotenv.config();

const app = express();
const allowedOrigins = [
    process.env.CLIENT_URL?.trim().replace(/\/+$/, ''),
    ...(process.env.NODE_ENV === 'development'
        ? ['http://localhost:3001', 'http://127.0.0.1:3001']
        : []),
].filter(Boolean);

app.use(
    ratelimiter({
        windowMs: 15 * 60 * 1000,
        max: process.env.NODE_ENV === 'production' ? 100 : 2000,
        standardHeaders: true,
        legacyHeaders: false,
        skip: (req) =>
            process.env.NODE_ENV !== 'production' &&
            ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.ip),
    })
);

app.use(
    cors({
        origin: (origin, callback) => {
            callback(null, !origin || allowedOrigins.includes(origin));
        },
        credentials: true,
    })
);

app.use(cookieParser())

app.use(express.json());

app.get('/api/health', (req, res) => {
    res.json({ message: 'Hello World!', });
});

// Routes

// Auth Routes
app.use('/api/auth', authRouter);
// Invitation Routes
app.use('/api/invitations', invitationRoutes);
// Listing Routes
app.use('/api/listings', listingRoutes);
app.use('/api/purchase-requests', purchaseRequestRoutes);
app.use('/api/users', userRoutes);
// Auction Routes
app.use('/api/auctions', auctionRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/coin-purchases', coinPurchaseRoutes);
app.use('/api/payments/paymob', paymobRoutes);
app.use('/api/v1/notifications', notificationRoutes);
if (process.env.NODE_ENV === 'development' && process.env.PAYMENT_MODE === 'MOCK') {
    app.use('/api/mock-payments', createMockPaymentRouter());
}
//Admin Routes
app.use('/api/admin', adminRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/notifications', notificationRoutes);





    // 404 Handler
    app.use((req, res) => {
        res.status(404).json({
            success: false,
            message: 'Page not found',
        });
    });

    // Global Error Handler
    export const globalErrorHandler = (err, req, res, next) => {
        const status = Number.isInteger(err.status) ? err.status : 500;
        const isUnexpected = status === 500 && !err.status;
        const message = process.env.NODE_ENV === "production" && isUnexpected
            ? "Internal Server Error"
            : (err.message || "Internal Server Error");

        res.status(status).json({
            success: false,
            message,
            status,
        });
    };

    app.use(globalErrorHandler);


    export default app;
