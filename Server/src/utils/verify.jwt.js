import JWT from "jsonwebtoken";
import generateError from "./generate.error.js";

const verifyJwt = (token, secret, invalidMessage = "Invalid or expired token") => {
    if (typeof token !== "string" || !token) {
        throw generateError(invalidMessage, 401);
    }

    try {
        return JWT.verify(token, secret);
    } catch {
        throw generateError(invalidMessage, 401);
    }
};

export default verifyJwt;
