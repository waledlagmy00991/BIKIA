const escapeHtml = (value = "") =>
    String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");

export const buildResetPasswordEmail = ({
    userName = "User",
    resetLink,
    lang = "en",
}) => {
    const isArabic = lang === "ar";
    const dir = isArabic ? "rtl" : "ltr";
    const align = isArabic ? "right" : "left";
    const font = isArabic
        ? "Tahoma, Arial, sans-serif"
        : "Arial, Helvetica, sans-serif";

    const safeUserName = escapeHtml(userName);
    const safeResetLink = escapeHtml(resetLink);

    const content = isArabic
        ? {
              subject: "إعادة تعيين كلمة المرور - BIKiA",
              tagline: "أشخاص أفضل · شركات أكثر أمانًا",
              title: "إعادة تعيين كلمة المرور",
              greeting: `أهلًا <bdi>${safeUserName}</bdi>،`,
              intro: "وصلنا طلب لإعادة تعيين كلمة المرور الخاصة بحسابك على BIKiA.",
              instruction: "اضغط على الزر التالي لإنشاء كلمة مرور جديدة:",
              button: "إعادة تعيين كلمة المرور",
              expiry: "هذا الرابط صالح لمدة 15 دقيقة فقط.",
              warningTitle: "لم تطلب هذا؟",
              warning:
                  "يمكنك تجاهل هذا البريد الإلكتروني بأمان، وستظل كلمة مرورك الحالية كما هي.",
              footer: "شكرًا لاستخدامك BIKiA",
              security: "رسالة تلقائية لأمان حسابك، يُرجى عدم الرد عليها.",
          }
        : {
              subject: "Reset Your BIKiA Password",
              tagline: "Better People · Safer Companies",
              title: "Reset Your Password",
              greeting: `Hello <bdi>${safeUserName}</bdi>,`,
              intro: "We received a request to reset the password for your BIKiA account.",
              instruction: "Click the button below to create a new password:",
              button: "Reset Password",
              expiry: "This link is valid for 15 minutes only.",
              warningTitle: "Didn't request this?",
              warning:
                  "You can safely ignore this email. Your current password will remain unchanged.",
              footer: "Thank you for using BIKiA",
              security: "This is an automated security email. Please do not reply.",
          };

    const logo = `<span dir="ltr" style="white-space:nowrap;">BIK<span style="color:#10a37f;">i</span>A</span>`;

    const html = `<!DOCTYPE html>
    <html lang="${isArabic ? "ar" : "en"}" dir="${dir}">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="color-scheme" content="light">
        <meta name="x-apple-disable-message-reformatting">
        <title>${escapeHtml(content.subject)}</title>
        <style>
            body { margin:0; padding:0; -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }
            table { border-collapse:collapse; }

            @media only screen and (max-width: 600px) {
                .outer-pad { padding:8px 0 !important; }
                .container { border-radius:0 !important; }
                .px        { padding-left:18px !important; padding-right:18px !important; }
                .title     { font-size:24px !important; }
                .btn       { width:100% !important; }
                .btn a     { display:block !important; padding:15px 20px !important; }
            }
        </style>
    </head>

    <body style="margin:0; padding:0; background:#f3f7f6; font-family:${font}; color:#18324a;">

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; background:#f3f7f6;">
        <tr>
            <td class="outer-pad" align="center" style="padding:24px 12px;">

                <table role="presentation" class="container" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; max-width:600px; background:#ffffff; border-radius:16px;">

                    <!-- Header -->
                    <tr>
                        <td class="px" style="padding:24px 28px 18px; text-align:${align};">
                            <div style="font-size:30px; font-weight:900; color:#18324a;">${logo}</div>
                            <p style="margin:6px 0 0; font-size:13px; line-height:1.6; color:#7d8fb3;">${content.tagline}</p>
                        </td>
                    </tr>

                    <!-- Hero -->
                    <tr>
                        <td style="padding:0 12px;">
                            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#eaf8f2; border-radius:14px;">
                                <tr>
                                    <td align="center" style="padding:32px 20px 8px; text-align:center;">
                                        <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center">
                                            <tr>
                                                <td align="center" valign="middle" width="76" height="76" style="width:76px; height:76px; background:#ffffff; border-radius:38px; font-size:36px; line-height:76px; text-align:center;">🔐</td>
                                            </tr>
                                        </table>
                                    </td>
                                </tr>
                                <tr>
                                    <td align="center" style="padding:12px 24px 32px; text-align:center;">
                                        <h1 class="title" style="margin:0; font-size:28px; line-height:1.4; color:#18324a;">${content.title}</h1>
                                        <div style="width:48px; height:4px; background:#10a37f; margin:14px auto 0; border-radius:4px; line-height:4px; font-size:0;">&nbsp;</div>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <!-- Message -->
                    <tr>
                        <td class="px" style="padding:28px 28px 0; text-align:${align};">
                            <p style="margin:0 0 12px; font-size:17px; line-height:1.8; font-weight:bold; color:#18324a;">${content.greeting}</p>
                            <p style="margin:0 0 12px; font-size:15px; line-height:1.9; color:#32465c;">${content.intro}</p>
                            <p style="margin:0; font-size:15px; line-height:1.9; color:#32465c;">${content.instruction}</p>
                        </td>
                    </tr>

                    <!-- Button -->
                    <tr>
                        <td class="px" align="center" style="padding:26px 28px 10px; text-align:center;">
                            <table role="presentation" class="btn" cellpadding="0" cellspacing="0" border="0" align="center">
                                <tr>
                                    <td align="center" bgcolor="#0e9f6e" style="background:#0e9f6e; border-radius:40px;">
                                        <a href="${safeResetLink}" target="_blank" style="display:inline-block; padding:15px 38px; font-size:16px; line-height:1.5; font-weight:bold; color:#ffffff; text-decoration:none; border-radius:40px;">
                                            ${content.button}
                                        </a>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <!-- Expiry -->
                    <tr>
                        <td class="px" style="padding:16px 28px 0;">
                            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#effaf6; border-${isArabic ? "right" : "left"}:4px solid #10a37f; border-radius:10px;">
                                <tr>
                                    <td style="padding:14px 18px; font-size:14px; line-height:1.8; color:#087f68; text-align:${align};">
                                        ⏱️ ${content.expiry}
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <!-- Security notice -->
                    <tr>
                        <td class="px" style="padding:24px 28px 28px; text-align:${align};">
                            <p style="margin:0 0 4px; font-size:14px; font-weight:bold; color:#18324a;">🛡️ ${content.warningTitle}</p>
                            <p style="margin:0; font-size:13px; line-height:1.8; color:#7d8fb3;">${content.warning}</p>
                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td class="px" style="background:#18324a; padding:24px 28px; border-radius:0 0 16px 16px; text-align:${align};">
                            <div style="font-size:24px; font-weight:900; color:#ffffff;">${logo}</div>
                            <p style="margin:12px 0 4px; padding-top:12px; border-top:1px solid #3d5670; font-size:13px; line-height:1.8; color:#d5e2e9;">${content.footer}</p>
                            <p style="margin:0; font-size:12px; line-height:1.7; color:#8fa5b3;">${content.security}</p>
                        </td>
                    </tr>

                </table>

                <p style="max-width:600px; margin:16px auto 0; font-size:11px; line-height:1.6; color:#9aa3aa; text-align:center;">
                    © ${new Date().getFullYear()} BIKiA
                </p>

            </td>
        </tr>
    </table>
    </body>
    </html>`;

    return { subject: content.subject, html };
};