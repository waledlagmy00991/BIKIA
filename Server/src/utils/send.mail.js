import nodemailer from "nodemailer";
import generateError from "./generate.error.js";

const RESEND_COOLDOWN_MS = 30 * 1000;
const lastSentAt = new Map();

const sendMail = async (to, subject, html, options = {}) => {
    const recipient = String(to ?? "").trim().toLowerCase();
    const lastSent = lastSentAt.get(recipient);
    const now = Date.now();

    if (lastSent && now - lastSent < RESEND_COOLDOWN_MS) {
        const waitSeconds = Math.ceil((RESEND_COOLDOWN_MS - (now - lastSent)) / 1000);
        throw generateError(
            `Please wait ${waitSeconds} seconds before requesting another email`,
            429
        );
    }

    const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS,
        },
    });

    const fromDisplay = options.fromName
        ? `"${String(options.fromName).replace(/["\r\n]/g, "")}" <${process.env.EMAIL_USER}>`
        : `"Bikia" <${process.env.EMAIL_USER}>`;

    const mailOptions = {
        from: fromDisplay,
        to: to,
        subject,
        html,
        ...(options.replyTo ? { replyTo: options.replyTo } : {}),
    };
    await transporter.sendMail(mailOptions);

    lastSentAt.set(recipient, Date.now());
    const timer = setTimeout(() => lastSentAt.delete(recipient), RESEND_COOLDOWN_MS);
    timer.unref?.();
};

export default sendMail;
