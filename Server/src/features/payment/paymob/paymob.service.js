import generateError from "../../../utils/generate.error.js";

const REQUEST_TIMEOUT_MS = 10_000;

const requiredValue = (env, name) => {
    const value = env[name]?.trim();
    if (!value) {
        throw generateError(`Missing required payment configuration: ${name}`, 503);
    }

    return value;
};

const isTestModeKey = (key, keyType) =>
    new RegExp(`^(?:[a-z]{3}_)?${keyType}_test_`).test(key);

const normalizeBaseUrl = (value) => {
    let url;

    try {
        url = new URL(value);
    } catch {
        throw generateError("PAYMOB_BASE_URL must be a valid HTTPS URL", 503);
    }

    if (url.protocol !== "https:" || url.username || url.password) {
        throw generateError("PAYMOB_BASE_URL must be a valid HTTPS URL", 503);
    }

    return url.origin;
};

const getIntegrationId = (env) => {
    const value = requiredValue(env, "PAYMOB_CARD_INTEGRATION_ID");
    const integrationId = Number(value);

    if (!Number.isSafeInteger(integrationId) || integrationId <= 0) {
        throw generateError("PAYMOB_CARD_INTEGRATION_ID must be a positive integer", 503);
    }

    return integrationId;
};

const getNotificationUrl = (env) => {
    const raw = env.PAYMOB_NOTIFICATION_URL?.trim()
        || (env.BACKEND_URL?.trim() ? `${env.BACKEND_URL.trim().replace(/\/+$/, "")}/api/payments/paymob/webhook` : "");
    const value = raw || requiredValue(env, "PAYMOB_NOTIFICATION_URL");
    let url;

    try {
        url = new URL(value);
    } catch {
        throw generateError("PAYMOB_NOTIFICATION_URL must be a valid HTTPS URL", 503);
    }

    const isLocalDevelopment =
        env.NODE_ENV !== "production" &&
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(url.hostname);

    if (url.protocol !== "https:" && !isLocalDevelopment) {
        throw generateError("PAYMOB_NOTIFICATION_URL must use HTTPS", 503);
    }

    return url.toString();
};

const toBillingPhone = (phone) => {
    const trimmedPhone = String(phone ?? "").trim();
    const digits = trimmedPhone.replace(/\D/g, "");

    if (!digits) {
        throw generateError("A valid company member phone number is required for payment", 400);
    }

    if (trimmedPhone.startsWith("+")) {
        return `+${digits}`;
    }

    if (digits.startsWith("00")) {
        return `+${digits.slice(2)}`;
    }

    if (digits.startsWith("20")) {
        return `+${digits}`;
    }

    if (digits.startsWith("0")) {
        return `+20${digits.slice(1)}`;
    }

    return `+${digits}`;
};

const toBillingCountry = (country) => {
    const normalizedCountry = String(country ?? "").trim();

    if (/^[A-Za-z]{2}$/.test(normalizedCountry)) {
        return normalizedCountry.toUpperCase();
    }

    if (normalizedCountry.toLowerCase() === "egypt" || normalizedCountry === "مصر") {
        return "EG";
    }

    throw generateError("Company country must be an ISO 3166-1 alpha-2 code", 400);
};

const createBillingData = ({ user, company }) => {
    const nameParts = String(user.name ?? "").trim().split(/\s+/).filter(Boolean);
    const firstName = nameParts.shift();

    if (!firstName || !user.email) {
        throw generateError("Company member name and email are required for payment", 400);
    }

    return {
        apartment: "NA",
        first_name: firstName,
        last_name: nameParts.join(" ") || firstName,
        street: company.street || "NA",
        building: "NA",
        phone_number: toBillingPhone(user.phone),
        city: company.city || "NA",
        country: toBillingCountry(company.country),
        email: user.email,
        floor: "NA",
        state: company.city || "NA",
    };
};

const createCheckoutUrl = (publicKey, clientSecret) => {
    const checkoutUrl = new URL("https://eg.checkout.paymob.com/");
    checkoutUrl.searchParams.set("publicKey", publicKey);
    checkoutUrl.searchParams.set("clientSecret", clientSecret);
    return checkoutUrl.toString();
};

const createPaymobIntention = async ({
    purchase,
    user,
    company,
    fetchImpl = fetch,
    env = process.env,
}) => {
    const secretKey = requiredValue(env, "PAYMOB_SECRET_KEY");
    const publicKey = requiredValue(env, "PAYMOB_PUBLIC_KEY");
    requiredValue(env, "PAYMOB_HMAC_SECRET");

    if (!isTestModeKey(secretKey, "sk") || !isTestModeKey(publicKey, "pk")) {
        throw generateError("Only Paymob Test Mode secret and public keys are accepted", 503);
    }

    const baseUrl = normalizeBaseUrl(
        env.PAYMOB_BASE_URL?.trim() || "https://accept.paymob.com"
    );
    const integrationId = getIntegrationId(env);
    const notificationUrl = getNotificationUrl(env);
    const amount = Number(purchase.amountPiasters);

    if (!Number.isSafeInteger(amount) || amount <= 0) {
        throw generateError("Payment amount must be a positive integer number of piasters", 400);
    }

    const requestBody = {
        amount,
        currency: "EGP",
        payment_methods: [integrationId],
        items: [
            {
                name: "BAME wallet top-up",
                amount,
                description: `BAME purchase ${purchase.id}`,
                quantity: 1,
            },
        ],
        billing_data: createBillingData({ user, company }),
        extras: {
            coinPurchaseId: purchase.id,
        },
        special_reference: purchase.id,
        expiration: 3600,
        notification_url: notificationUrl,
    };

    if (env.PAYMOB_REDIRECTION_URL?.trim()) {
        requestBody.redirection_url = env.PAYMOB_REDIRECTION_URL.trim();
    } else if (env.BACKEND_URL?.trim()) {
        requestBody.redirection_url = `${env.BACKEND_URL.trim().replace(/\/+$/, "")}/api/payments/paymob/callback`;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
        const response = await fetchImpl(`${baseUrl}/v1/intention/`, {
            method: "POST",
            headers: {
                Authorization: `Token ${secretKey}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify(requestBody),
            signal: controller.signal,
        });

        if (!response.ok) {
            throw generateError(
                "Paymob rejected the payment intention. Verify the Card integration is enabled for EGP and uses the same Test mode as the secret key.",
                502
            );
        }

        let responseData;
        try {
            responseData = await response.json();
        } catch {
            throw generateError("Paymob returned an invalid payment intention response", 502);
        }

        const clientSecret = responseData?.client_secret;
        const paymentId = responseData?.id;
        const orderId = responseData?.intention_order_id;

        if (
            typeof clientSecret !== "string" ||
            !clientSecret ||
            (typeof paymentId !== "string" && typeof paymentId !== "number") ||
            (typeof orderId !== "string" && typeof orderId !== "number")
        ) {
            throw generateError(
                "Paymob returned incomplete intention details. Confirm the selected integration supports Unified Checkout.",
                502
            );
        }

        return {
            checkoutUrl: createCheckoutUrl(publicKey, clientSecret),
            providerPaymentId: String(paymentId),
            providerOrderId: String(orderId),
        };
    } catch (error) {
        if (error.status) {
            throw error;
        }

        if (error.name === "AbortError") {
            throw generateError("Paymob payment intention request timed out", 504);
        }

        throw generateError("Unable to reach Paymob to create a payment intention", 502);
    } finally {
        clearTimeout(timeout);
    }
};

export {
    createBillingData,
    createCheckoutUrl,
    createPaymobIntention,
    getIntegrationId,
    requiredValue,
};
