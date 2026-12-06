import bcryptjs from "bcryptjs";
import { prisma } from "../../../config/db.js";
import { generateAccessToken, generateRefreshToken } from "../../../utils/generate.jwt.js";
import generateError from "../../../utils/generate.error.js"
import { hashRefreshToken } from "../../../utils/hashing.js";


const loginService = async ({ email, password }) => {

  if (!email || !password) {
    throw generateError("Email and password are required", 400)
  }

  //find user
  const user = await prisma.user.findUnique({
    where: {
      email: email.trim().toLowerCase(),
    },
    include: {
      company: true,
      roles: true,
    }
  })

  //Reject an unknown email
  if (!user) {
    throw generateError("Invalid email or password", 401)
  }
  //Verify the password
  const isPasswordValid = await bcryptjs.compare(
    password,
    user.password
  );

  if (!isPasswordValid) {
    throw generateError("Invalid email or password", 401)
  }

  // Check the user's account status
  if (user.status !== "ACTIVE") {
    if (user.status === "INACTIVE") {
      throw generateError("Your account is inactive. An admin will activate your account soon.", 403)
    }
    throw generateError("Your account is not active", 403)

  }




  //JWT payload 
  const payload = {
    userId: user.id,
    companyId: user.companyId,
    roles: user.roles.map((role) => role.name),
  };

  //create JWT
  const accessToken = await generateAccessToken(payload);

  const refreshToken = await generateRefreshToken({ id: user.id });
  const hashedRefreshToken = await hashRefreshToken(refreshToken);

  await prisma.user.update({
    where: { id: user.id },
    data: { refreshToken: hashedRefreshToken },
  });



  //return safe data  ==> without password
  return {
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      status: user.status,
      roles: user.roles.map((role) => role.name),
    },
    company: {
      id: user.company.id,
      name: user.company.name,
      status: user.company.status,
      verificationStatus: user.company.verificationStatus,
    }
  }
}


export default loginService;