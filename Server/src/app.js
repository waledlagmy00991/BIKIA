import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import cookieParser from 'cookie-parser';
import ratelimiter from 'express-rate-limit';

import authRouter from './features/auth/auth.routes.js';
import listingRoutes from './features/Listing/listing.routes.js';
import invitationRoutes from './features/invitation/invitation.routes.js';
import purchaseRequestRoutes from './features/purchaseRequest/purchase.request.routes.js';
import companyVerificationRoutes from './features/auth/companyVerification/company.verification.routes.js';
import adminRoutes from './features/admin/admin.routes.js';
import userRoutes from './features/users/user.routes.js';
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
const allowedOrigins = [
    process.env.FRONTEND_URL,
    process.env.BACKEND_URL,
    'http://localhost:3000',
    'http://localhost:3001',
].filter(Boolean);

app.use(
    cors({
        origin: allowedOrigins,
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
app.use("/api/company-verification", companyVerificationRoutes);
// Invitation Routes
app.use('/api/invitations', invitationRoutes);
// Listing Routes
app.use('/api/listings', listingRoutes);
app.use('/api/purchase-requests', purchaseRequestRoutes);
app.use('/api/users', userRoutes);
//Admin Routes
app.use('/api/admin', adminRoutes);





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


    export default app;
