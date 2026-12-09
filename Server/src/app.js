import path from 'node:path';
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
import walletTransferRoutes from './features/payment/walletTransfer/wallet.transfer.routes.js';
import paymobRoutes from './features/payment/paymob/paymob.routes.js';
import createMockPaymentRouter from './features/payment/mock/mock.payment.routes.js';
import supportRoutes from './features/support/support.routes.js';
import previewRoutes from './features/preview/preview.routes.js';
import notificationRoutes from './features/notifications/notification.routes.js';
import chatRoutes from './features/chat/chat.routes.js';
import botRoutes from './features/bot/bot.routes.js';
import demandRoutes from './features/demands/demand.routes.js';
import platformStatsRoutes from './features/stats/platform.stats.routes.js';
import shippingRoutes from './features/shipping/shipping.routes.js';
dotenv.config();

const app = express();

app.use(
    ratelimiter({
        windowMs: 15 * 60 * 1000,
        max: process.env.NODE_ENV === 'production' ? 300 : 2000,
        standardHeaders: true,
        legacyHeaders: false,
        skip: (req) =>
            process.env.NODE_ENV !== 'production' &&
            ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.ip),
    })
);
export const allowedOrigins = [
    process.env.FRONTEND_URL,
    process.env.CLIENT_URL,
    process.env.BACKEND_URL,
    'http://localhost:3000',
    'http://localhost:3001',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:3001',
].filter(Boolean);

app.use(
    cors({
        origin: allowedOrigins,
        credentials: true,
    })
);

app.use(cookieParser())

app.use(express.json());
app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));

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
app.use('/api/wallet-transfers', walletTransferRoutes);
app.use('/api/payments/paymob', paymobRoutes);
if (process.env.NODE_ENV === 'development' && process.env.PAYMENT_MODE === 'MOCK') {
    app.use('/api/mock-payments', createMockPaymentRouter());
}
//Admin Routes
app.use('/api/admin', adminRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/previews', previewRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/chats', chatRoutes);
app.use('/api/bot', botRoutes);
app.use('/api/demands', demandRoutes);
app.use('/api/shipping', shippingRoutes);
app.use('/api/stats', platformStatsRoutes);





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
            ...(err.code && { code: err.code }),
            ...(err.reason && { reason: err.reason }),
        });
    });


    export default app;
