import generateError from "../../utils/generate.error.js";

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

const toAsciiDigits = (text) =>
    [...text]
        .map((char) => {
            const arabicIndex = ARABIC_DIGITS.indexOf(char);
            if (arabicIndex !== -1) return String(arabicIndex);
            const persianIndex = PERSIAN_DIGITS.indexOf(char);
            if (persianIndex !== -1) return String(persianIndex);
            return char;
        })
        .join("");

const EMAIL_PATTERN = /[a-z0-9._%+-]+\s*(?:@|\(at\)|\[at\])\s*[a-z0-9.-]+\s*\.\s*[a-z]{2,}/i;
const URL_PATTERN = /(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(?:com|net|org|io|me|co|app|eg|sa|ae|ly|jo)\b/i;
const HANDLE_PATTERN = /(?:^|\s)@[a-z0-9_]{2,}/i;
const PHONE_PATTERN = /(?:\+?\d[\s\-.]?){8,}/;
const SOCIAL_PATTERN = /واتس|واتس\s*اب|تليجرام|تيليجرام|تيك\s*توك|فيسبوك|فيس\s*بوك|انستجرام|انستغرام|ماسنجر|سناب|تويتر|لينكد|فايبر|زووم|whats\s*app|telegram|facebook|instagram|insta\b|messenger|snapchat|tiktok|twitter|linkedin|viber|zoom/i;
const OFF_PLATFORM_PATTERN = /خارج\s*(?:الموقع|المنصة|بيكيا)|بر[هّ]?\s*(?:الموقع|المنصة)|برا\s*(?:الموقع|المنصة)|outside\s+(?:the\s+)?(?:site|platform|website)|off[\s-]?platform|تحويل\s*بنكي|حساب\s*بنكي|ايبان|آيبان|iban|western\s*union|ويسترن\s*يونيون|paypal|باي\s*بال|فودافون\s*كاش|vodafone\s*cash|instapay|انستا\s*باي/i;
const CONTACT_PATTERN = /ايميل|إيميل|بريد|رقم\s*(?:الموبايل|التليفون|الهاتف|جي|ك)|رقمي|موبايل|موبيل|تليفون|هاتف|اتصل|اتصلي|كلمني|كلميني|email|gmail|hotmail|yahoo|outlook|phone|mobile|call\s+me/i;

const RULES = [
    { reason: "EMAIL", pattern: EMAIL_PATTERN },
    { reason: "PHONE", pattern: PHONE_PATTERN },
    { reason: "LINK", pattern: URL_PATTERN },
    { reason: "SOCIAL", pattern: HANDLE_PATTERN },
    { reason: "SOCIAL", pattern: SOCIAL_PATTERN },
    { reason: "OFF_PLATFORM", pattern: OFF_PLATFORM_PATTERN },
    { reason: "CONTACT", pattern: CONTACT_PATTERN },
];

const detectBlockedContent = (body) => {
    const normalized = toAsciiDigits(String(body ?? ""));
    const match = RULES.find(({ pattern }) => pattern.test(normalized));
    return match ? match.reason : null;
};

const assertMessageAllowed = (body) => {
    const reason = detectBlockedContent(body);
    if (!reason) {
        return null;
    }
    const error = generateError(
        "Sharing emails, phone numbers, links or any contact outside Bikia is not allowed in this chat",
        422
    );
    error.code = "CHAT_CONTACT_BLOCKED";
    error.reason = reason;
    throw error;
};

export { assertMessageAllowed, detectBlockedContent };
