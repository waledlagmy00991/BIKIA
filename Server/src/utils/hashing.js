import bcryptjs from "bcryptjs";
import generateError from "./generate.error.js";
const hashPassword = async (password) => {
    const salt = await bcryptjs.genSalt(10);
    const hashedPassword = await bcryptjs.hash(password, salt);
    return hashedPassword;
}

const comparePassword = async (password, hashedPassword) => {
    let compareResult = await bcryptjs.compare(password, hashedPassword);
    if (!compareResult) 
        throw  generateError("Invalid password", 401);
  
}


const hashRefreshToken = async (refreshToken) => {
    const salt = await bcryptjs.genSalt(10);
    const hashedToken = await bcryptjs.hash(refreshToken, salt);
    return hashedToken;
}

const compareRefreshToken = async (refreshToken, hashedRefreshToken) => {
    let compareResult = await bcryptjs.compare(refreshToken, hashedRefreshToken);
    if (!compareResult) 
        throw  generateError("Invalid refresh token", 401);
    return compareResult;
}

export { hashPassword, comparePassword, hashRefreshToken, compareRefreshToken };