import { CATEGORIES, CONDITIONS } from '@bikia/catalog/listings';

export const STEPS = ['material', 'quantity', 'pricing', 'location', 'review'];
export const STEP_COUNT = STEPS.length;
export const STEP_PERCENT = 100 / STEP_COUNT;

export const LIMITS = {
  titleMin: 3,
  titleMax: 10,
  notesMax: 500,
  descriptionMin: 30,
  descriptionMax: 3000,
  addressMax: 200,
  imagesMin: 3,
  imagesMax: 10,
  imageBytes: 10 * 1024 * 1024,
  videosMin: 1,
  videosMax: 2,
  videoMin: 5,
  videoMax: 60,
  videoBytes: 100 * 1024 * 1024,
  priceMax: 9_999_999_999.99,
  quantityMax: 99_999_999_999.999,
};

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
export const MATERIAL_CATEGORIES = CATEGORIES;
export const MATERIAL_CONDITIONS = CONDITIONS;

export const OTHER_CATEGORY = 'others';
export const QUANTITY_MODES = ['fixed', 'dynamic'];
export const SHIPPING_RESPONSIBILITIES = ['buyer', 'seller', 'platform'];

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isOtherCategory(categoryId, categories = []) {
  if (!categoryId) return false;
  if (categoryId === OTHER_CATEGORY) return true;
  const matched = categories.find((c) => c.id === categoryId);
  const name = String(matched?.name ?? '').trim().toLowerCase();
  return name === 'others' || name === 'other';
}

export const UNIT_GROUPS = [
  {
    id: 'weight',
    units: [
      { symbol: 'g', en: 'Gram', ar: 'جرام' },
      { symbol: 'kg', en: 'Kilogram', ar: 'كيلوجرام' },
      { symbol: 'ton', en: 'Ton', ar: 'طن', abbr: 'TON' },
    ],
  },
  {
    id: 'volume',
    units: [
      { symbol: 'L', en: 'Liter', ar: 'لتر' },
      { symbol: 'm³', en: 'Cubic meter', ar: 'متر مكعب' },
    ],
  },
  {
    id: 'length',
    units: [
      { symbol: 'mm', en: 'Millimeter', ar: 'مليمتر' },
      { symbol: 'cm', en: 'Centimeter', ar: 'سنتيمتر' },
      { symbol: 'm', en: 'Meter', ar: 'متر' },
    ],
  },
  {
    id: 'area',
    units: [{ symbol: 'm²', en: 'Square meter', ar: 'متر مربع' }],
  },
  {
    id: 'count',
    units: [
      { symbol: 'piece', en: 'Piece', ar: 'قطعة' },
      { symbol: 'unit', en: 'Unit', ar: 'وحدة' },
      { symbol: 'set', en: 'Set', ar: 'مجموعة' },
      { symbol: 'roll', en: 'Roll', ar: 'لفة' },
      { symbol: 'bale', en: 'Bale', ar: 'بالة' },
      { symbol: 'box', en: 'Box', ar: 'صندوق' },
      { symbol: 'container', en: 'Container', ar: 'حاوية' },
    ],
  },
];

const UNITS = UNIT_GROUPS.flatMap((group) => group.units);
export const UNIT_SYMBOLS = UNITS.map((unit) => unit.symbol);

const isSymbol = (symbol) => /^[A-Za-z]{1,2}[²³]?$/.test(symbol);

export function unitLabel(symbol, lang) {
  const unit = UNITS.find((candidate) => candidate.symbol === symbol);
  if (!unit) return symbol;
  if (unit.abbr) return `${lang === 'ar' ? unit.ar : unit.en} (${unit.abbr})`;
  if (lang === 'ar') return isSymbol(unit.symbol) ? `${unit.ar} (${unit.symbol})` : unit.ar;
  return unit.en.toLowerCase() === unit.symbol.toLowerCase() ? unit.en : `${unit.en} (${unit.symbol})`;
}

export function unitShort(symbol, lang) {
  const unit = UNITS.find((candidate) => candidate.symbol === symbol);
  return lang === 'ar' && unit && !isSymbol(unit.symbol) ? unit.ar : symbol;
}

export const MATERIAL_SPECS = {};

export const initialForm = () => ({
  title: '',
  category: '',
  customCategory: '',
  specification: '',
  condition: '',
  images: [],
  videos: [],

  quantityMode: '',
  quantity: '',
  minimumOrder: '',
  unit: '',
  quantityNotes: '',

  price: '',
  negotiable: '',
  shippingIncluded: '',

  country: '',
  city: '',
  address: '',
  shippingResponsibility: '',
});

export function cleanNumber(value) {
  const cleaned = String(value ?? '')
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٫،,]/g, '.')
    .replace(/[^\d.]/g, '');
  const [integerPart, ...decimalParts] = cleaned.split('.');
  return decimalParts.length ? `${integerPart}.${decimalParts.join('')}` : integerPart;
}

const asText = (value) => String(value ?? '').trim();
const countWords = (value) => asText(value).split(/\s+/).filter(Boolean).length;
const oneOf = (value, list) => list.includes(value);
const REQUIRED = 'listings.new.err.required';

function number(value, { decimals, max }) {
  const cleaned = asText(value);
  if (!cleaned) return REQUIRED;
  if (!/^\d+(\.\d+)?$/.test(cleaned) || Number(cleaned) <= 0) return 'listings.new.err.number';
  if (Number(cleaned) > max) return 'listings.new.err.tooLarge';
  if ((cleaned.split('.')[1] ?? '').length > decimals) return `listings.new.err.decimals${decimals}`;
  return null;
}

const validators = {
  material(form, categories = []) {
    const errors = {};
    const title = asText(form.title);
    const words = title.split(/\s+/).filter(Boolean).length;
    if (!title) errors.title = REQUIRED;
    else if (words < LIMITS.titleMin || words > LIMITS.titleMax)
      errors.title = {
        key: 'listings.new.err.title',
        vars: { min: LIMITS.titleMin, max: LIMITS.titleMax },
      };
    else if (title.length > 150) errors.title = 'listings.new.err.long';

    if (!asText(form.category)) errors.category = REQUIRED;
    else if (categories.length > 0 && !UUID_PATTERN.test(form.category)) errors.category = REQUIRED;
    else if (isOtherCategory(form.category, categories)) {
      if (!asText(form.customCategory)) errors.customCategory = REQUIRED;
      else if (asText(form.customCategory).length > 60) errors.customCategory = 'listings.new.err.long';
    }
    if (!asText(form.specification)) errors.specification = REQUIRED;
    else if (
      asText(form.specification).length < LIMITS.descriptionMin ||
      asText(form.specification).length > LIMITS.descriptionMax
    )
      errors.specification = {
        key: 'listings.new.err.description',
        vars: { min: LIMITS.descriptionMin, max: LIMITS.descriptionMax },
      };
    else if (
      MATERIAL_SPECS[form.category]?.length &&
      !MATERIAL_SPECS[form.category].some((specification) => specification.value === form.specification)
    )
      errors.specification = REQUIRED;

    if (!oneOf(form.condition, MATERIAL_CONDITIONS)) errors.condition = REQUIRED;

    const imageCount = form.images.length;
    if (imageCount < LIMITS.imagesMin)
      errors.images = {
        key: 'listings.new.err.imagesMin',
        vars: { min: LIMITS.imagesMin },
      };
    else if (imageCount > LIMITS.imagesMax)
      errors.images = {
        key: 'listings.new.err.imagesMax',
        vars: { max: LIMITS.imagesMax },
      };

    const videos = form.videos;
    if (videos.length < LIMITS.videosMin) errors.videos = 'listings.new.err.videoRequired';
    else if (videos.length > LIMITS.videosMax)
      errors.videos = {
        key: 'listings.new.err.videosMax',
        vars: { max: LIMITS.videosMax },
      };
    else if (videos.some((video) => !(video.duration >= LIMITS.videoMin)))
      errors.videos = {
        key: 'listings.new.err.videoShort',
        vars: { min: LIMITS.videoMin },
      };
    else if (videos.some((video) => video.duration > LIMITS.videoMax))
      errors.videos = {
        key: 'listings.new.err.videoLong',
        vars: { max: LIMITS.videoMax },
      };
    return errors;
  },

  quantity(form) {
    const errors = {};
    if (!oneOf(form.quantityMode, QUANTITY_MODES)) errors.quantityMode = REQUIRED;
    const quantityError = number(form.quantity, { decimals: 3, max: LIMITS.quantityMax });
    if (quantityError) errors.quantity = quantityError;
    if (form.quantityMode === 'dynamic') {
      const minimumOrderError = number(form.minimumOrder, {
        decimals: 3,
        max: LIMITS.quantityMax,
      });
      if (minimumOrderError) errors.minimumOrder = minimumOrderError;
      else if (!quantityError && Number(form.minimumOrder) > Number(form.quantity))
        errors.minimumOrder = 'listings.new.err.minOverTotal';
    }
    if (!oneOf(form.unit, UNIT_SYMBOLS)) errors.unit = REQUIRED;
    if (asText(form.quantityNotes).length > LIMITS.notesMax)
      errors.quantityNotes = {
        key: 'listings.new.err.notes',
        vars: { max: LIMITS.notesMax },
      };
    return errors;
  },

  pricing(form) {
    const errors = {};
    const priceError = number(form.price, { decimals: 2, max: LIMITS.priceMax });
    if (priceError) errors.price = priceError;
    if (!oneOf(form.negotiable, ['yes', 'no'])) errors.negotiable = REQUIRED;
    if (!oneOf(form.shippingIncluded, ['yes', 'no'])) errors.shippingIncluded = REQUIRED;
    return errors;
  },

  location(form) {
    const errors = {};
    if (!asText(form.country)) errors.country = REQUIRED;
    else if (countWords(form.country) > 2) errors.country = 'listings.new.err.twoWords';
    else if (asText(form.country).length > 60) errors.country = 'listings.new.err.long';
    if (!asText(form.city)) errors.city = REQUIRED;
    else if (countWords(form.city) > 2) errors.city = 'listings.new.err.twoWords';
    else if (asText(form.city).length > 60) errors.city = 'listings.new.err.long';
    if (!asText(form.address)) errors.address = REQUIRED;
    else if (asText(form.address).length > LIMITS.addressMax)
      errors.address = { key: 'listings.new.err.notes', vars: { max: LIMITS.addressMax } };
    if (!oneOf(form.shippingResponsibility, SHIPPING_RESPONSIBILITIES)) errors.shippingResponsibility = REQUIRED;
    return errors;
  },
};

export const validateStep = (step, form, categories = []) =>
  (validators[STEPS[step - 1]] ?? (() => ({})))(form, categories);

export function validateAll(form, categories = []) {
  for (let step = 1; step < STEP_COUNT; step += 1) {
    const errors = validateStep(step, form, categories);
    if (Object.keys(errors).length) return { step, errors };
  }
  return null;
}

export function errorText(translate, error) {
  if (!error) return '';
  if (typeof error === 'string') return translate(error);
  return Object.entries(error.vars ?? {}).reduce(
    (output, [name, value]) => output.replaceAll(`{${name}}`, String(value)),
    translate(error.key),
  );
}

export const PENDING_STATUS = 'pending_review';

export function buildPendingListing(form) {
  return {
    status: PENDING_STATUS,
    submittedAt: new Date().toISOString(),
    title: asText(form.title),
    category: form.category,
    specification: asText(form.specification),
    quantityMode: form.quantityMode,
    quantity: Number(form.quantity),
    minimumOrder: form.quantityMode === 'dynamic' ? Number(form.minimumOrder) : null,
    unit: form.unit,
    price: Number(form.price),
  };
}

export const LISTINGS_ENDPOINT = '/api/listings';

const LISTING_TYPES = { fixed: 'FIXED', dynamic: 'DYNAMIC' };
const SHIPPING_RESPONSIBILITY_MAP = { buyer: 'BUYER', seller: 'SELLER', platform: 'ANY' };

export function buildListingFormData(form, categories = []) {
  const formData = new FormData();
  const add = (name, value) => formData.append(name, String(value));
  add('title', asText(form.title));
  add('description', asText(form.specification));
  add('type', LISTING_TYPES[form.quantityMode] ?? 'FIXED');
  add('salesMethod', 'FIXED_PRICE');
  add('price', asText(form.price));
  add('totalQuantity', asText(form.quantity));
  if (form.quantityMode === 'dynamic') add('minimumOrderQuantity', asText(form.minimumOrder));
  add('unit', form.unit);
  add('condition', form.condition);
  add('governorate', asText(form.country));
  add('city', asText(form.city));
  add('fullAddress', asText(form.address));
  add('shippingResponsibility', SHIPPING_RESPONSIBILITY_MAP[form.shippingResponsibility] ?? 'ANY');
  add('categoryId', form.category);
  const specifications = {
    negotiable: form.negotiable === 'yes',
    shippingIncluded: form.shippingIncluded === 'yes',
    ...(asText(form.quantityNotes) ? { quantityNotes: asText(form.quantityNotes) } : {}),
    ...(isOtherCategory(form.category, categories) && asText(form.customCategory)
      ? { customCategory: asText(form.customCategory) }
      : {}),
  };
  add('specifications', JSON.stringify(specifications));
  form.images.forEach((image) => formData.append('images', image.file));
  form.videos.forEach((video) => formData.append('videos', video.file));
  return formData;
}
