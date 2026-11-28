import nodemailer from "nodemailer";

const sendMail = async (to, subject, html) => {
    const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS,
        },
    });

    const mailOptions = {
        from: `"Bikia" <${process.env.EMAIL_USER}>`,
        to: to,
        subject,
        html,
    };
    await transporter.sendMail(mailOptions);

}

export default sendMail;