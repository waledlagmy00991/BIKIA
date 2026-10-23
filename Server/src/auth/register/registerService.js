import prisma from "../../prismaClient.js";
import JWT from 'jsonwebtoken'
import { hashPassword } from "../../utils/hashing.js";
import { checkExists, checkNotExists } from '../../utils/checkModelExistence.js'
import sendMail from '../../utils/sendMail.js'
import generateError from '../../utils/generateError.js'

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

    let existingUser = await checkExists(prisma.user, { email: userData.email })
    if (existingUser) {
        if (existingUser.status === "ACTIVE")
            throw generateError("User already exists", 400);
        else if (existingUser.status === "PENDING") {
            let verifyMailToken = JWT.sign({ id: existingUser.id }, process.env.MAIL_TOKEN_SECRET_KEY, {
                expiresIn: "15m",
            });

            let htmlForEmail = `<a href="${process.env.BACKEND_URL}/api/auth/verify-mail?token=${verifyMailToken}">verify</a>
    <p>Click the link to verify your email</p>
    <h1>note: this link will expires in 15 minutes</h1>`;
            await sendMail(existingUser.email, "Verify your email", htmlForEmail);
            return { message: "please check your email to verify your account" };
        }
        else if (existingUser.status === "INACTIVE")
            throw generateError("User is not active", 400);

    }
    await checkNotExists(prisma.company, "company", { email: companyData.email })

    const hashedPassword = await hashPassword(userData.password);

    const result = await prisma.company.create({
        data: {
            ...companyData,

            User: {
                create: {
                    ...userData,
                    password: hashedPassword,

                    Role: {
                        connect: {
                            name: "OWNER",
                        },
                    },
                },
            },
        },
        include: {
            User: {
                include: {
                    Role: true,
                },
            },
        },
    });

    userData = result.User[0];


    let verifyMailToken = JWT.sign({ id: userData.id }, process.env.MAIL_TOKEN_SECRET_KEY, {
        expiresIn: "15m",
    });
    

    
    await prisma.user.update({
        where: { id: userData.id },
        data: { verifyMailToken: verifyMailToken },
    });
 
    let htmlForEmail = `<a href="${process.env.BACKEND_URL}/api/auth/verify-mail?token=${verifyMailToken}">verify</a>
                      <p>Click the link to verify your email</p>
                      <h1>note: this link will expires in 15 minutes</h1>`;

    await sendMail(userData.email, "Verify your email", htmlForEmail);


    return { result };

}
export default registerService;