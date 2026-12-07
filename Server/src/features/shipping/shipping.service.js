import { Prisma } from "../../generated/prisma/client.ts";
import generateError from "../../utils/generate.error.js";
import { toDecimal } from "../auction/money.js";

const Decimal = Prisma.Decimal;

export const BUNDLE_WEIGHT_KG = 100;

// Published heavy-freight rates per ~100 kg bundle, grouped by delivery zone
// (reference: Bosta "Heavy Bulky" rate card). Editable defaults — refine with
// the actual carrier contract prices.
const BUNDLE_PRICES = {
    cairoGiza: new Decimal("564"),
    alexandriaBehira: new Decimal("614"),
    deltaCanal: new Decimal("694"),
    nearUpper: new Decimal("800"),
    farUpperMatrouh: new Decimal("994"),
    northCoast: new Decimal("1100"),
    sinaiNewValley: new Decimal("1194"),
};

const DEFAULT_BUNDLE_PRICE = BUNDLE_PRICES.nearUpper;

const GOVERNORATE_ZONES = {
    cairo: "cairoGiza",
    giza: "cairoGiza",
    "القاهرة": "cairoGiza",
    "الجيزة": "cairoGiza",
    alexandria: "alexandriaBehira",
    alex: "alexandriaBehira",
    beheira: "alexandriaBehira",
    "الاسكندرية": "alexandriaBehira",
    "الإسكندرية": "alexandriaBehira",
    "البحيرة": "alexandriaBehira",
    dakahlia: "deltaCanal",
    damietta: "deltaCanal",
    gharbia: "deltaCanal",
    "كفر الشيخ": "deltaCanal",
    kafrElSheikh: "deltaCanal",
    monufia: "deltaCanal",
    qalyubia: "deltaCanal",
    sharqia: "deltaCanal",
    sharkia: "deltaCanal",
    "الدقهلية": "deltaCanal",
    "دمياط": "deltaCanal",
    "الغربية": "deltaCanal",
    "المنوفية": "deltaCanal",
    "القليوبية": "deltaCanal",
    "الشرقية": "deltaCanal",
    ismailia: "deltaCanal",
    "portsaid": "deltaCanal",
    portSaid: "deltaCanal",
    suez: "deltaCanal",
    "الاسماعيلية": "deltaCanal",
    "الإسماعيلية": "deltaCanal",
    "بورسعيد": "deltaCanal",
    "السويس": "deltaCanal",
    "بني سويف": "nearUpper",
    benisuef: "nearUpper",
    "beni suef": "nearUpper",
    minya: "nearUpper",
    "المنيا": "nearUpper",
    assiut: "nearUpper",
    asyut: "nearUpper",
    "اسيوط": "nearUpper",
    "أسيوط": "nearUpper",
    fayoum: "nearUpper",
    "الفيوم": "nearUpper",
    sohag: "farUpperMatrouh",
    "سوهاج": "farUpperMatrouh",
    qena: "farUpperMatrouh",
    "قنا": "farUpperMatrouh",
    aswan: "farUpperMatrouh",
    "اسوان": "farUpperMatrouh",
    "أسوان": "farUpperMatrouh",
    luxor: "farUpperMatrouh",
    "الاقصر": "farUpperMatrouh",
    "الأقصر": "farUpperMatrouh",
    "red sea": "farUpperMatrouh",
    redSea: "farUpperMatrouh",
    "البحر الأحمر": "farUpperMatrouh",
    matrouh: "farUpperMatrouh",
    "مطروح": "farUpperMatrouh",
    "new valley": "farUpperMatrouh",
    newValley: "farUpperMatrouh",
    "الوادي الجديد": "farUpperMatrouh",
    "north coast": "northCoast",
    northCoast: "northCoast",
    "الساحل الشمالي": "northCoast",
    sinai: "sinaiNewValley",
    "north sinai": "sinaiNewValley",
    "south sinai": "sinaiNewValley",
    "شمال سيناء": "sinaiNewValley",
    "جنوب سيناء": "sinaiNewValley",
    arish: "sinaiNewValley",
    "العريش": "sinaiNewValley",
    sharm: "sinaiNewValley",
    "شرم الشيخ": "sinaiNewValley",
};

const ARABIC_INDIC = /[٠-٩]/g;
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

const normalizePlace = (value) => {
    if (value == null) return "";
    return String(value)
        .replace(ARABIC_INDIC, (d) => String(ARABIC_DIGITS.indexOf(d)))
        .toLowerCase()
        .replace(/[ً-ْٰ]/g, "")
        .replace(/[أإآ]/g, "ا")
        .replace(/ة/g, "ه")
        .replace(/[^a-z0-9ء-ي\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
};

const GOVERNORATE_LOOKUP = new Map(
    Object.entries(GOVERNORATE_ZONES).map(([name, zone]) => [normalizePlace(name), zone]),
);

const zoneForGovernorate = (governorate) => {
    const key = normalizePlace(governorate);
    if (!key) return null;
    if (GOVERNORATE_LOOKUP.has(key)) return GOVERNORATE_LOOKUP.get(key);
    if (key.length >= 5) {
        for (const [name, zone] of GOVERNORATE_LOOKUP) {
            if (key.includes(name) || name.includes(key)) return zone;
        }
    }
    return null;
};

export const bundlePriceFor = (governorate) =>
    BUNDLE_PRICES[zoneForGovernorate(governorate)] ?? DEFAULT_BUNDLE_PRICE;

// Governorate names in the same order as the Address.gov index (gov.0..gov.26).
export const GOVERNORATE_NAMES = [
    "Cairo", "Giza", "Alexandria", "Qalyubia", "Port Said", "Suez", "Ismailia",
    "Dakahlia", "Sharqia", "Gharbia", "Monufia", "Beheira", "Damietta",
    "Kafr El Sheikh", "Fayoum", "Beni Suef", "Minya", "Assiut", "Sohag",
    "Qena", "Luxor", "Aswan", "Red Sea", "Matrouh", "North Sinai",
    "South Sinai", "New Valley",
];

export const governorateNameFor = (gov) => {
    const index = Number(gov);
    return Number.isInteger(index) && index >= 0 && index < GOVERNORATE_NAMES.length
        ? GOVERNORATE_NAMES[index]
        : null;
};

export const destinationForAddress = (address) => {
    if (!address) return null;
    return governorateNameFor(address.gov) ?? address.city ?? null;
};

const formatAddressSnapshot = (address) => {
    if (!address) return null;
    const governorate = governorateNameFor(address.gov);
    return [
        address.street,
        address.building ? `Building ${address.building}` : null,
        address.details,
        address.city,
        governorate,
    ].filter(Boolean).join(", ");
};

// Resolves the buyer's delivery address for platform-paid shipping. When
// addressId is omitted, a single saved address is used automatically; with
// several addresses the buyer must pick one explicitly.
export const resolveDeliveryAddress = async (tx, { userId, addressId }) => {
    const addresses = await tx.address.findMany({
        where: { userId },
        orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    });
    if (!addresses.length) {
        throw generateError("Add a delivery address before paying for platform shipping", 400);
    }

    let address = null;
    if (addressId) {
        address = addresses.find((item) => item.id === addressId) ?? null;
        if (!address) {
            throw generateError("The selected delivery address was not found", 400);
        }
    } else if (addresses.length === 1) {
        address = addresses[0];
    } else {
        const preferred = addresses.find((item) => item.isDefault) ?? null;
        if (preferred) address = preferred;
    }
    if (!address) {
        throw generateError("Choose a delivery address before paying", 400);
    }

    return {
        address,
        destination: destinationForAddress(address),
        snapshot: formatAddressSnapshot(address),
    };
};

// Estimated weight per single unit for non-weight units. Weight units are
// exact; everything else uses a conservative per-piece estimate.
const UNIT_KG = {
    g: new Decimal("0.001"),
    kg: new Decimal("1"),
    ton: new Decimal("1000"),
    L: new Decimal("1"),
    "m³": new Decimal("500"),
    "m²": new Decimal("50"),
    mm: new Decimal("0.1"),
    cm: new Decimal("1"),
    m: new Decimal("10"),
    piece: new Decimal("25"),
    unit: new Decimal("25"),
    set: new Decimal("25"),
    roll: new Decimal("30"),
    bale: new Decimal("80"),
    box: new Decimal("40"),
    container: new Decimal("500"),
};

const DEFAULT_UNIT_KG = new Decimal("100");

export const weightKgFor = (quantity, unit) =>
    toDecimal(quantity).mul(UNIT_KG[unit] ?? DEFAULT_UNIT_KG);

export const bundlesForWeight = (weightKg) => {
    const kg = toDecimal(weightKg);
    if (kg.lessThanOrEqualTo(0)) return 0;
    return Math.max(1, Math.ceil(kg.div(BUNDLE_WEIGHT_KG).toNumber()));
};

export const computeShippingAmount = ({ quantity, unit, destination }) => {
    const weightKg = weightKgFor(quantity, unit);
    const bundles = bundlesForWeight(weightKg);
    const bundlePrice = bundlePriceFor(destination);
    const raw = bundlePrice.mul(bundles);
    const amount = raw.div(10).ceil().mul(10).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    return {
        amount,
        weightKg: weightKg.toDecimalPlaces(3),
        bundles,
        bundlePrice,
        destination: destination ?? null,
    };
};

// Exact payment quote for platform-shipped orders: resolves the buyer's
// delivery address, recomputes shipping, and returns the final totals.
export const quoteOrderShipping = async (tx, { userId, addressId = null, quantity, unit, productAmount }) => {
    const delivery = await resolveDeliveryAddress(tx, { userId, addressId });
    const shipping = computeShippingAmount({ quantity, unit, destination: delivery.destination });
    const product = toDecimal(productAmount);
    return {
        delivery,
        productAmount: product,
        shipping,
        total: product.plus(shipping.amount),
    };
};
