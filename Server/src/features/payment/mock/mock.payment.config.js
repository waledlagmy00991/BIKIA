import generateError from "../../../utils/generate.error.js";

const isMockPaymentMode = (env = process.env) =>
    env.NODE_ENV === "development" && env.PAYMENT_MODE === "MOCK";

console.log ("isMockPaymentMode", isMockPaymentMode(), process.env.NODE_ENV, process.env.PAYMENT_MODE);


const ensureMockPaymentMode = (env) => {
    if (!isMockPaymentMode(env)) {
        throw generateError("Mock payments are available only in development MOCK mode", 404);
    }
};

export { ensureMockPaymentMode, isMockPaymentMode };
