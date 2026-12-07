import { prisma } from "../../../config/db.js";
import JWT from "jsonwebtoken";
import { hashPassword } from "../../../utils/hashing.js";
import {
  checkExists,
  checkNotExists,
} from "../../../utils/check.model.existence.js";
import sendMail from "../../../utils/send.mail.js";
import generateError from "../../../utils/generate.error.js";
import { applyRegistrationInterests } from "../../interests/interest.service.js";

const registerService = async (data) => {
  let companyData = data.companyData;
  let userData = data.userData;

  // const user = await prisma.user.findUnique({
  //     where: {
  //         email: email
  //     }
  // })

  // if (user)
  //     throw generateError("User already exists", 400);

  userData.email = userData.email.trim().toLowerCase();

  companyData.email = companyData.email.trim().toLowerCase();

  let existingUser = await checkExists(prisma.user, { email: userData.email });

  if (existingUser) {
    if (existingUser.status === "ACTIVE")
      throw generateError("User already exists", 400);
    else if (existingUser.status === "PENDING") {
      let verifyMailToken = JWT.sign(
        { id: existingUser.id },
        process.env.MAIL_TOKEN_SECRET_KEY,
        {
          expiresIn: "15m",
        },
      );

      let htmlForEmail = `<a href="${process.env.CLIENT_URL}/api/auth/verify-email?token=${verifyMailToken}">verify</a>
             <p>Click the link to verify your email</p>
             <h1>note: this link will expires in 15 minutes</h1>`;

      await prisma.user.update({
        where: { id: existingUser.id },
        data: { verifyMailToken: verifyMailToken },
      });

      await sendMail(existingUser.email, "Verify your email", htmlForEmail);

      return { message: "please check your email to verify your account" };
    } else if (existingUser.status === "INACTIVE")
      throw generateError("this User is not active", 400);
  }
  await checkNotExists(prisma.company, "company", { email: companyData.email });

  const hashedPassword = await hashPassword(userData.password);

  let result;
  try {
    result = await prisma.company.create({
      data: {
        ...companyData,

        users: {
          create: {
            ...userData,
            password: hashedPassword,

            roles: {
              connect: {
                name: "OWNER",
              },
            },
          },
        },
      },
      include: {
        users: {
          include: {
            roles: true,
          },
        },
      },
    });
  } catch (error) {
    if (error?.code === "P2002") {
      throw generateError(
        "An account with this email or phone number already exists",
        409,
      );
    }
    throw error;
  }

  userData = result.users[0];

  try {
    await applyRegistrationInterests(userData.id, {
      categoryIds: data.interestIds ?? [],
      customInterest: data.customInterest ?? "",
    });
  } catch (interestError) {
    console.error("Failed to save registration interests:", interestError);
  }

  let verifyMailToken = JWT.sign(
    { id: userData.id },
    process.env.MAIL_TOKEN_SECRET_KEY,
    {
      expiresIn: "15m",
    },
  );

  await prisma.user.update({
    where: { id: userData.id },
    data: { verifyMailToken: verifyMailToken, status: "PENDING" },
  });

  let htmlForEmail = `
<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="x-apple-disable-message-reformatting">
    <title>Verify Your Email - BIKiA</title>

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
                padding: 24px 18px !important;
            }

            .hero-title {
                font-size: 24px !important;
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
    font-family:Arial, Helvetica, sans-serif; color:#18324a;">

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
                            style="padding:24px 28px 18px;">

                            <div class="logo-big"
                                style="font-size:30px; font-weight:900;
                                color:#18324a;">
                                BIK<span style="color:#10a37f;">i</span>A
                            </div>

                            <p style="margin:6px 0 0; font-size:13px;
                                line-height:1.6; color:#7d8fb3;">
                                Better People · Safer Companies
                            </p>
                        </td>
                    </tr>

                    <!-- Hero -->
                    <tr>
                        <td style="padding:0 12px;">

                            <table role="presentation" width="100%"
                                cellpadding="0" cellspacing="0" border="0"
                                style="background:#eaf8f2;
                                border-radius:14px;">

                                <tr>
                                    <td class="hero-text" valign="middle"
                                        style="padding:32px 28px;
                                        text-align:left;">

                                        <div style="font-size:26px;">
                                            ✉️
                                        </div>

                                        <h1 class="hero-title"
                                            style="margin:10px 0;
                                            font-size:28px; line-height:1.4;
                                            color:#18324a;">
                                            Welcome to BIKiA!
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
                                            Thank you for creating an account
                                            with BIKiA! We're excited to have
                                            you on board. Just one more step
                                            before you get started.
                                        </p>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <!-- Verification Message -->
                    <tr>
                        <td class="px"
                            style="padding:24px 28px 0;">

                            <table role="presentation" width="100%"
                                cellpadding="0" cellspacing="0" border="0"
                                style="background:#effaf6;
                                border-left:4px solid #10a37f;
                                border-radius:10px;">

                                <tr>
                                    <td style="padding:16px 18px;">

                                        <p style="margin:0 0 6px;
                                            font-size:13px;
                                            color:#526579;">
                                            Email Verification
                                        </p>

                                        <p style="margin:0; font-size:16px;
                                            line-height:1.7;
                                            font-weight:bold;
                                            color:#087f68;">
                                            Please verify your email address
                                            to activate your account.
                                        </p>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <!-- Verification Button -->
                    <tr>
                        <td class="px" align="center"
                            style="padding:28px 28px 12px;
                            text-align:center;">

                            <p style="margin:0 0 20px;
                                font-size:16px; line-height:1.8;
                                color:#3d5a80;">
                                Click the button below to verify your email
                                and complete your registration:
                            </p>

                            <table role="presentation" class="btn"
                                cellpadding="0" cellspacing="0"
                                border="0" align="center">

                                <tr>
                                    <td align="center" bgcolor="#0e9f6e"
                                        style="background:#0e9f6e;
                                        border-radius:40px;">

                                        <a href="${process.env.CLIENT_URL}/api/auth/verify-email?token=${verifyMailToken}"
                                            style="display:inline-block;
                                            padding:15px 36px;
                                            font-size:16px;
                                            line-height:1.5;
                                            font-weight:bold;
                                            color:#ffffff;
                                            text-decoration:none;
                                            border-radius:40px;">
                                            Verify My Email →
                                        </a>
                                    </td>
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
                                🕒 This verification link will expire
                                in 15 minutes.
                            </p>
                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td class="px"
                            style="background:#18324a;
                            padding:24px 28px;
                            border-radius:0 0 16px 16px;">

                            <div style="font-size:24px;
                                font-weight:900; color:#ffffff;">
                                BIK<span style="color:#10a37f;">i</span>A
                            </div>

                            <p style="margin:12px 0 0;
                                padding-top:12px;
                                border-top:1px solid #3d5670;
                                font-size:13px; line-height:1.8;
                                color:#d5e2e9;">
                                Together for safer and stronger workplaces.
                            </p>
                        </td>
                    </tr>

                </table>
            </td>
        </tr>
    </table>
</body>
</html>`;

  await sendMail(userData.email, "Verify your email", htmlForEmail);

  return { result };
};
export default registerService;
