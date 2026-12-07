import generateError from "../../../utils/generate.error.js";

const isMockPaymentMode = (env = process.env) =>
    env.NODE_ENV === "development" && env.PAYMENT_MODE === "MOCK";



const ensureMockPaymentMode = (env) => {
    if (!isMockPaymentMode(env)) {
        throw generateError("Mock payments are available only in development MOCK mode", 404);
    }
};

export { ensureMockPaymentMode, isMockPaymentMode };
