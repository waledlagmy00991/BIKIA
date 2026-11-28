
const escapeHtml = (value = "") =>
    String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

const buildInvitationEmail = ({
    inviterName: rawInviterName,
    roleName: rawRoleName,
    invitationLink: rawInvitationLink,
    lang = "en",
}) => {
    const inviterName = escapeHtml(rawInviterName);
    const roleName = escapeHtml(rawRoleName);
    const invitationLink = escapeHtml(rawInvitationLink);

    const isRtl = lang === "ar";
    const dir = isRtl ? "rtl" : "ltr";
    const align = isRtl ? "right" : "left";
    const font = isRtl
        ? "Tahoma, Arial, sans-serif"
        : "Arial, Helvetica, sans-serif";

    const texts = {
        en: {
            subject: `${rawInviterName} invited you to join BIKiA`,
            tagline: "Better People · Safer Companies",
            title: "You're Invited to Join",
            intro: `<strong>${inviterName}</strong> has invited you to join their company on BIKiA — the platform that helps companies manage their people, workplaces, and safety, all in one place.`,
            role: "Your assigned role",
            cta: "To accept your invitation and get started, click below:",
            button: "View Invitation →",
            fallback:
                "If the button doesn't work, copy this link into your browser:",
            features: [
                ["🛡️", "Safer Workplaces", "Build a safer environment for everyone."],
                ["🤝", "Better Collaboration", "Work together more effectively."],
                ["📈", "Smarter Management", "Make data-driven decisions."],
                ["🌱", "A Stronger Future", "Because people matter."],
            ],
            expiry: "This invitation will expire in 3 days.",
            footer: "Together for safer and stronger workplaces.",
        },
        ar: {
            subject: `${rawInviterName} دعاك للانضمام إلى BIKiA`,
            tagline: "أشخاص أفضل · شركات أكثر أمانًا",
            title: "تمت دعوتك للانضمام إلى",
            intro: `قام <strong>${inviterName}</strong> بدعوتك للانضمام إلى شركته على BIKiA — المنصة التي تساعد الشركات على إدارة موظفيها وأماكن العمل والسلامة في مكان واحد.`,
            role: "الدور المخصص لك",
            cta: "لقبول الدعوة والبدء، اضغط على الزر أدناه:",
            button: "عرض الدعوة ←",
            fallback:
                "إذا لم يعمل الزر، انسخ الرابط التالي إلى المتصفح:",
            features: [
                ["🛡️", "أماكن عمل آمنة", "بيئة أكثر أمانًا للجميع."],
                ["🤝", "تعاون أفضل", "اعملوا معًا بفعالية أكبر."],
                ["📈", "إدارة أذكى", "قرارات مبنية على البيانات."],
                ["🌱", "مستقبل أقوى", "لأن الناس هم الأهم."],
            ],
            expiry: "ستنتهي صلاحية هذه الدعوة خلال 3 أيام.",
            footer: "معًا من أجل أماكن عمل أكثر أمانًا وقوة.",
        },
    }[isRtl ? "ar" : "en"];

    const logo = `
        <span dir="ltr" style="white-space:nowrap;">
            BIK<span style="color:#10a37f;">i</span>A
        </span>
    `;

    const featureCells = texts.features
        .map(
            ([icon, title, desc]) => `
                <td class="feat" width="25%" valign="top"
                    style="width:25%; padding:6px;">
                    <table role="presentation" width="100%"
                        cellpadding="0" cellspacing="0" border="0"
                        style="border:1px solid #e8efed; border-radius:12px;">
                        <tr>
                            <td align="center"
                                style="padding:16px 8px; text-align:center;">
                                <div style="font-size:25px; line-height:1.5;">
                                    ${icon}
                                </div>
                                <p style="margin:8px 0 6px; font-size:13px;
                                    line-height:1.5; font-weight:bold;
                                    color:#18324a;">
                                    ${title}
                                </p>
                                <p style="margin:0; font-size:12px;
                                    line-height:1.6; color:#7d8fb3;">
                                    ${desc}
                                </p>
                            </td>
                        </tr>
                    </table>
                </td>
            `
        )
        .join("");

    const html = `
    <!DOCTYPE html>
    <html lang="${isRtl ? "ar" : "en"}" dir="${dir}">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="x-apple-disable-message-reformatting">
        <title>${escapeHtml(texts.subject)}</title>

        <style>
            body {
                margin: 0;
                padding: 0;
                -webkit-text-size-adjust: 100%;
                -ms-text-size-adjust: 100%;
            }

            table {
                border-collapse: collapse;
            }

            @media only screen and (max-width: 600px) {
                .outer-pad {
                    padding: 8px 0 !important;
                }

                .container {
                    border-radius: 0 !important;
                }

                .px {
                    padding-left: 16px !important;
                    padding-right: 16px !important;
                }

                .hero-text {
                    display: block !important;
                    width: auto !important;
                    padding: 24px 18px !important;
                }

                .hero-title {
                    font-size: 24px !important;
                }

                .feat {
                    display: inline-block !important;
                    width: 50% !important;
                    box-sizing: border-box !important;
                }

                .btn {
                    width: 100% !important;
                }

                .btn a {
                    display: block !important;
                    padding: 15px 20px !important;
                }

                .logo-big {
                    font-size: 26px !important;
                }
            }
        </style>
    </head>

    <body style="margin:0; padding:0; background:#f3f7f6;
        font-family:${font}; color:#18324a;">

        <table role="presentation" width="100%" cellpadding="0"
            cellspacing="0" border="0"
            style="width:100%; background:#f3f7f6;">
            <tr>
                <td class="outer-pad" align="center"
                    style="padding:24px 12px;">

                    <table role="presentation" class="container"
                        width="100%" cellpadding="0" cellspacing="0"
                        border="0"
                        style="width:100%; max-width:600px;
                        background:#ffffff; border-radius:16px;">

                        <!-- Header -->
                        <tr>
                            <td class="px"
                                style="padding:24px 28px 18px;
                                text-align:${align};">

                                <div class="logo-big"
                                    style="font-size:30px; font-weight:900;
                                    color:#18324a;">
                                    ${logo}
                                </div>

                                <p style="margin:6px 0 0; font-size:13px;
                                    line-height:1.6; color:#7d8fb3;">
                                    ${texts.tagline}
                                </p>
                            </td>
                        </tr>

                        <!-- Hero -->
                        <tr>
                            <td style="padding:0 12px;">
                                <table role="presentation" dir="${dir}"
                                    width="100%" cellpadding="0"
                                    cellspacing="0" border="0"
                                    style="background:#eaf8f2;
                                    border-radius:14px;">

                                    <tr>
                                        <td class="hero-text" width="100%"
                                            valign="middle"
                                            style="padding:32px 28px;
                                            text-align:${align};">

                                            <div style="font-size:26px;">
                                                👋
                                            </div>

                                            <h1 class="hero-title"
                                                style="margin:10px 0;
                                                font-size:28px; line-height:1.4;
                                                color:#18324a;">
                                                ${texts.title}<br>${logo}!
                                            </h1>

                                            <div style="width:48px; height:4px;
                                                background:#10a37f;
                                                margin:14px 0;
                                                border-radius:4px;
                                                line-height:4px; font-size:0;">
                                                &nbsp;
                                            </div>

                                            <p style="margin:0; font-size:15px;
                                                line-height:1.9;
                                                color:#32465c;">
                                                ${texts.intro}
                                            </p>
                                        </td>
                                    </tr>
                                </table>
                            </td>
                        </tr>

                        <!-- Role -->
                        <tr>
                            <td class="px"
                                style="padding:20px 28px 0;">

                                <table role="presentation" dir="${dir}"
                                    width="100%" cellpadding="0"
                                    cellspacing="0" border="0"
                                    style="background:#effaf6;
                                    border-${isRtl ? "right" : "left"}:4px solid #10a37f;
                                    border-radius:10px;">

                                    <tr>
                                        <td style="padding:16px 18px;
                                            text-align:${align};">

                                            <p style="margin:0 0 6px;
                                                font-size:13px;
                                                color:#526579;">
                                                ${texts.role}
                                            </p>

                                            <p style="margin:0; font-size:20px;
                                                line-height:1.5;
                                                font-weight:bold;
                                                color:#087f68;">
                                                <bdi>${roleName}</bdi>
                                            </p>
                                        </td>
                                    </tr>
                                </table>
                            </td>
                        </tr>

                        <!-- Invitation Button -->
                        <tr>
                            <td class="px" align="center"
                                style="padding:28px 28px 12px;
                                text-align:center;">

                                <p style="margin:0 0 20px;
                                    font-size:16px; line-height:1.8;
                                    color:#3d5a80;">
                                    ${texts.cta}
                                </p>

                                <table role="presentation" class="btn"
                                    cellpadding="0" cellspacing="0"
                                    border="0" align="center">
                                    <tr>
                                        <td align="center" bgcolor="#0e9f6e"
                                            style="background:#0e9f6e;
                                            border-radius:40px;">

                                            <a href="${invitationLink}"
                                                style="display:inline-block;
                                                padding:15px 36px;
                                                font-size:16px;
                                                line-height:1.5;
                                                font-weight:bold;
                                                color:#ffffff;
                                                text-decoration:none;
                                                border-radius:40px;">
                                                ${texts.button}
                                            </a>
                                        </td>
                                    </tr>
                                </table>
                            </td>
                        </tr>

                        <!-- Fallback Link -->
                        <tr>
                            <td class="px"
                                style="padding:12px 28px 24px;">

                                <table role="presentation" dir="${dir}"
                                    width="100%" cellpadding="0"
                                    cellspacing="0" border="0"
                                    style="background:#effaf6;
                                    border-radius:10px;">

                                    <tr>
                                        <td style="padding:16px;
                                            text-align:${align};
                                            font-size:13px; line-height:1.8;
                                            color:#526579;">

                                            <p style="margin:0 0 10px;">
                                                🔗 ${texts.fallback}
                                            </p>

                                            <a href="${invitationLink}"
                                                dir="ltr"
                                                style="color:#18324a;
                                                font-weight:bold;
                                                overflow-wrap:anywhere;
                                                word-break:break-all;
                                                text-decoration:underline;">
                                                ${invitationLink}
                                            </a>
                                        </td>
                                    </tr>
                                </table>
                            </td>
                        </tr>

                        <!-- Features -->
                        <tr>
                            <td style="padding:0 16px 20px;
                                font-size:0; text-align:center;">

                                <table role="presentation" dir="${dir}"
                                    width="100%" cellpadding="0"
                                    cellspacing="0" border="0">
                                    <tr>
                                        ${featureCells}
                                    </tr>
                                </table>
                            </td>
                        </tr>

                        <!-- Expiry -->
                        <tr>
                            <td align="center"
                                style="padding:20px;
                                border-top:1px solid #e8efed;
                                text-align:center;">

                                <p style="margin:0; font-size:13px;
                                    line-height:1.8; color:#7d8fb3;">
                                    🕒 ${texts.expiry}
                                </p>
                            </td>
                        </tr>

                        <!-- Footer -->
                        <tr>
                            <td class="px"
                                style="background:#18324a;
                                padding:24px 28px;
                                border-radius:0 0 16px 16px;
                                text-align:${align};">

                                <div style="font-size:24px;
                                    font-weight:900; color:#ffffff;">
                                    ${logo}
                                </div>

                                <p style="margin:12px 0 0;
                                    padding-top:12px;
                                    border-top:1px solid #3d5670;
                                    font-size:13px; line-height:1.8;
                                    color:#d5e2e9;">
                                    ${texts.footer}
                                </p>
                            </td>
                        </tr>

                    </table>
                </td>
            </tr>
        </table>
    </body>
    </html>`;

    return {
        subject: texts.subject,
        html,
    };
};
export default buildInvitationEmail;