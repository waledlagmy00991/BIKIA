import nodemailer from "nodemailer";

const sendMail = async (to, subject, html, options = {}) => {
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
};

export default sendMail;
