import { prisma } from "../../../config/db.js";
import JWT from 'jsonwebtoken'
import { hashPassword } from "../../../utils/hashing.js";
import { checkExists, checkNotExists } from '../../../utils/check.model.existence.js'
import sendMail from '../../../utils/send.mail.js'
import generateError from '../../../utils/generate.error.js'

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

    let existingUser = await checkExists(prisma.user, { email: userData.email })

    if (existingUser) {

        if (existingUser.status === "ACTIVE")
            throw generateError("User already exists", 400);

        else if (existingUser.status === "PENDING") {
            let verifyMailToken = JWT.sign({ id: existingUser.id }, process.env.MAIL_TOKEN_SECRET_KEY, {
                expiresIn: "15m",
            });

            let htmlForEmail = `<a href="${process.env.CLIENT_URL}/api/auth/verify-email?token=${verifyMailToken}">verify</a>
             <p>Click the link to verify your email</p>
             <h1>note: this link will expires in 15 minutes</h1>`;

            await prisma.user.update({
                where: { id: existingUser.id },
                data: { verifyMailToken: verifyMailToken },
            });

            await sendMail(existingUser.email, "Verify your email", htmlForEmail);

            return { message: "please check your email to verify your account" };

        }
        else if (existingUser.status === "INACTIVE")
            throw generateError("this User is not active", 400);

    }
    await checkNotExists(prisma.company, "company", { email: companyData.email })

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
            throw generateError("An account with this email or phone number already exists", 409);
        }
        throw error;
    }

    userData = result.users[0];


    let verifyMailToken = JWT.sign({ id: userData.id }, process.env.MAIL_TOKEN_SECRET_KEY, {
        expiresIn: "15m",
    });



    await prisma.user.update({
        where: { id: userData.id },
        data: { verifyMailToken: verifyMailToken, status: "PENDING" },
    });

    let htmlForEmail = `<a href="${process.env.CLIENT_URL}/api/auth/verify-email?token=${verifyMailToken}">verify</a>
                      <p>Click the link to verify your email</p>
                      <h1>note: this link will expires in 15 minutes</h1>`;

    await sendMail(userData.email, "Verify your email", htmlForEmail);


    return { result };

}
export default registerService;