import express from 'express';
import { loginRoutes } from './features/auth/login/loginRoutes.js';
import { meRoutes } from './features/auth/me/meRouter.js';
import { invitationRoutes } from "./features/invitation/invitationRoutes.js";
import forgotPasswordRoutes from "./features/auth/forgotPassword/forgotPasswordRoutes.js";
import resetPasswordRoutes from "./features/auth/resetPassword/resetPasswordRoutes.js";
const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

//routes 
app.use("/api/auth", loginRoutes);
app.use("/api/auth" , meRoutes);
app.use("/api/invitations", invitationRoutes);
app.use("/api/auth", forgotPasswordRoutes);
app.use("/api/auth", resetPasswordRoutes);
// Error Middleware
app.use((err, req, res, next) => {
  console.error(err.stack);

  res.status(err.status || 500).json({
    success: false,
    message: err.message || "Internal Server Error",
  });
});

export default app;