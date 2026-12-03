import { MIN_INCREMENT, MIN_STARTING_PRICE } from '@bikia/catalog/auctions';
import {
  LIMITS as LISTING_LIMITS,
  MATERIAL_CATEGORIES,
  MATERIAL_CONDITIONS,
  OTHER_CATEGORY,
  UNIT_SYMBOLS,
} from '@/lib/listings/create';

export const STEPS = ['material', 'quantity', 'pricing', 'schedule', 'review'];
export const STEP_COUNT = STEPS.length;
export const STEP_PERCENT = 100 / STEP_COUNT;
export const DAY_MS = 24 * 60 * 60 * 1000;
export const DURATIONS = ['1', '3', '7', '14'];
export const START_MODES = ['now', 'later'];

export const LIMITS = {
  titleMin: LISTING_LIMITS.titleMin,
  titleMax: LISTING_LIMITS.titleMax,
  descriptionMin: LISTING_LIMITS.descriptionMin,
  descriptionMax: 500,
  notesMax: LISTING_LIMITS.notesMax,
  imagesMin: LISTING_LIMITS.imagesMin,
  imagesMax: LISTING_LIMITS.imagesMax,
  imageBytes: LISTING_LIMITS.imageBytes,
  videosMin: LISTING_LIMITS.videosMin,
  videosMax: LISTING_LIMITS.videosMax,
  videoMin: LISTING_LIMITS.videoMin,
  videoMax: LISTING_LIMITS.videoMax,
  videoBytes: LISTING_LIMITS.videoBytes,
  priceMax: LISTING_LIMITS.priceMax,
  quantityMax: LISTING_LIMITS.quantityMax,
};

export const initialForm = () => ({
  title: '',
  category: '',
  customCategory: '',
  description: '',
  condition: '',
  images: [],
  videos: [],

  quantity: '',
  unit: '',
  quantityNotes: '',

  startPrice: '',
  increment: '',
  useReserve: false,
  reserve: '',

  startMode: 'now',
  startAt: '',
  duration: '',
  endAt: '',

  country: '',
  city: '',
});

const REQUIRED = 'listings.new.err.required';
const asText = (value) => String(value ?? '').trim();
const countWords = (value) => asText(value).split(/\s+/).filter(Boolean).length;
const oneOf = (value, list) => list.includes(value);

export function reserveValue(form) {
  const text = asText(form.reserve);
  return form.useReserve && text ? text : '';
}

export function resolveWindow(form, now = Date.now()) {
  const start = form.startMode === 'later' ? Date.parse(form.startAt) : now;
  const end = form.duration === 'custom' ? Date.parse(form.endAt) : start + Number(form.duration) * DAY_MS;
  return { start, end };
}

export function toLocalInput(ms) {
  const date = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatWhen(ms, lang) {
  const locale = lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB';
  return new Date(ms).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
}

export function previewValues(form) {
  const start = Number(form.startPrice);
  const step = Number(form.increment);
  if (!(start >= MIN_STARTING_PRICE) || !(step >= MIN_INCREMENT)) return null;
  const reserve = Number(reserveValue(form));
  const hasReserve = reserve >= start && reserve > 0;
  return {
    opening: start,
    firstBid: start + step,
    reserve: hasReserve ? reserve : null,
    bids: hasReserve ? Math.max(1, Math.ceil((reserve - start) / step)) : 0,
  };
}

function amount(value, { decimals, max }) {
  const text = asText(value);
  if (!text) return REQUIRED;
  if (!/^\d+(\.\d+)?$/.test(text) || Number(text) <= 0) return 'listings.new.err.number';
  if (Number(text) > max) return 'listings.new.err.tooLarge';
  if ((text.split('.')[1] ?? '').length > decimals) return `listings.new.err.decimals${decimals}`;
  return null;
}

function place(value) {
  if (!asText(value)) return REQUIRED;
  if (countWords(value) > 2) return 'listings.new.err.twoWords';
  if (asText(value).length > 60) return 'listings.new.err.long';
  return null;
}

const validators = {
  material(form) {
    const errors = {};
    const title = asText(form.title);
    const words = countWords(title);
    if (!title) errors.title = REQUIRED;
    else if (words < LIMITS.titleMin || words > LIMITS.titleMax) {
      errors.title = { key: 'listings.new.err.title', vars: { min: LIMITS.titleMin, max: LIMITS.titleMax } };
    }
    if (!oneOf(form.category, MATERIAL_CATEGORIES)) errors.category = REQUIRED;
    else if (form.category === OTHER_CATEGORY) {
      if (!asText(form.customCategory)) errors.customCategory = REQUIRED;
      else if (asText(form.customCategory).length > 60) errors.customCategory = 'listings.new.err.long';
    }
    const desc = asText(form.description);
    if (!desc) errors.description = REQUIRED;
    else if (desc.length < LIMITS.descriptionMin || desc.length > LIMITS.descriptionMax) {
      errors.description = {
        key: 'listings.new.err.description',
        vars: { min: LIMITS.descriptionMin, max: LIMITS.descriptionMax },
      };
    }
    if (!oneOf(form.condition, MATERIAL_CONDITIONS)) errors.condition = REQUIRED;
    if (form.images.length < LIMITS.imagesMin) {
      errors.images = { key: 'listings.new.err.imagesMin', vars: { min: LIMITS.imagesMin } };
    } else if (form.images.length > LIMITS.imagesMax) {
      errors.images = { key: 'listings.new.err.imagesMax', vars: { max: LIMITS.imagesMax } };
    }
    if (form.videos.length < LIMITS.videosMin) {
      errors.videos = 'listings.new.err.videoRequired';
    } else if (form.videos.length > LIMITS.videosMax) {
      errors.videos = { key: 'listings.new.err.videosMax', vars: { max: LIMITS.videosMax } };
    } else if (form.videos.some((video) => !(video.duration >= LIMITS.videoMin))) {
      errors.videos = { key: 'listings.new.err.videoShort', vars: { min: LIMITS.videoMin } };
    } else if (form.videos.some((video) => video.duration > LIMITS.videoMax)) {
      errors.videos = { key: 'listings.new.err.videoLong', vars: { max: LIMITS.videoMax } };
    }
    return errors;
  },

  quantity(form) {
    const errors = {};
    const quantity = amount(form.quantity, { decimals: 3, max: LIMITS.quantityMax });
    if (quantity) errors.quantity = quantity;
    if (!oneOf(form.unit, UNIT_SYMBOLS)) errors.unit = REQUIRED;
    if (asText(form.quantityNotes).length > LIMITS.notesMax) {
      errors.quantityNotes = { key: 'listings.new.err.notes', vars: { max: LIMITS.notesMax } };
    }
    return errors;
  },

  pricing(form) {
    const errors = {};
    const start = amount(form.startPrice, { decimals: 2, max: LIMITS.priceMax });
    if (start) errors.startPrice = start;
    else if (Number(form.startPrice) < MIN_STARTING_PRICE) errors.startPrice = 'auc.err.startPrice';
    const step = amount(form.increment, { decimals: 2, max: LIMITS.priceMax });
    if (step) errors.increment = step;
    else if (Number(form.increment) < MIN_INCREMENT) errors.increment = 'auc.err.increment';
    const reserve = reserveValue(form);
    if (reserve) {
      const problem = amount(reserve, { decimals: 2, max: LIMITS.priceMax });
      if (problem) errors.reserve = problem;
      else if (!errors.startPrice && Number(reserve) < Number(form.startPrice)) errors.reserve = 'auc.err.reserve';
    }
    return errors;
  },

  schedule(form, now = Date.now()) {
    const errors = {};
    if (!oneOf(form.startMode, START_MODES)) errors.startMode = REQUIRED;
    if (form.startMode === 'later') {
      const start = Date.parse(form.startAt);
      if (!form.startAt || Number.isNaN(start)) errors.startAt = 'auc.err.startAt';
      else if (start < now) errors.startAt = 'auc.new.err.startPast';
    }
    if (!oneOf(form.duration, [...DURATIONS, 'custom'])) errors.duration = 'auc.new.err.duration';
    if (form.duration === 'custom') {
      const { start, end } = resolveWindow(form, now);
      if (!form.endAt || Number.isNaN(end)) errors.endAt = 'auc.err.endAt';
      else if (!errors.startAt && end <= start) errors.endAt = 'auc.err.endAt';
    }
    const country = place(form.country);
    if (country) errors.country = country;
    const city = place(form.city);
    if (city) errors.city = city;
    return errors;
  },
};

export const validateStep = (step, form) => (validators[STEPS[step - 1]] ?? (() => ({})))(form);

export function validateAll(form) {
  for (let step = 1; step < STEP_COUNT; step += 1) {
    const errors = validateStep(step, form);
    if (Object.keys(errors).length) return { step, errors };
  }
  return null;
}

const CATEGORY_NAMES = {
  metals: 'Metals',
  plastics: 'Plastics',
  paper: 'Paper & Cardboard',
  glass: 'Glass',
  leather: 'Leather',
  wood: 'Wood',
  others: 'Others',
};

function resolveCategoryId(slug, categories = []) {
  const target = (CATEGORY_NAMES[slug] ?? String(slug ?? '')).toLowerCase();
  const match = categories.find((item) => item?.name?.toLowerCase() === target);
  if (match?.id) return match.id;
  const fallback = categories.find((item) => item?.name?.toLowerCase() === 'others');
  return fallback?.id ?? categories[0]?.id ?? '';
}

export function buildAuctionPayload(form, now = Date.now()) {
  const { start, end } = resolveWindow(form, now);
  const reserve = reserveValue(form);
  return {
    title: asText(form.title),
    category: form.category,
    customCategory: form.category === OTHER_CATEGORY ? asText(form.customCategory) : '',
    description: asText(form.description),
    condition: form.condition,
    images: form.images.map((image) => image.file.name),
    videos: form.videos.map((video) => video.file.name),
    quantity: Number(form.quantity),
    unit: form.unit,
    quantityNotes: asText(form.quantityNotes),
    startingPrice: Number(form.startPrice),
    increment: Number(form.increment),
    reservePrice: reserve ? Number(reserve) : null,
    startAt: new Date(start).toISOString(),
    endAt: new Date(end).toISOString(),
    country: asText(form.country),
    city: asText(form.city),
  };
}

export function buildAuctionFormData(form, categories = [], now = Date.now()) {
  const { start, end } = resolveWindow(form, now);
  const reserve = reserveValue(form);
  const country = asText(form.country);
  const city = asText(form.city);
  const fullAddress = [city, country].filter(Boolean).join(', ') || city || country;
  const description = asText(form.description);
  const listingData = {
    title: asText(form.title),
    description,
    type: 'FIXED',
    salesMethod: 'AUCTION',
    price: Number(form.startPrice),
    totalQuantity: Number(form.quantity),
    unit: form.unit,
    condition: String(form.condition || 'used').toUpperCase(),
    governorate: country,
    city,
    fullAddress,
    shippingResponsibility: 'ANY',
    categoryId: resolveCategoryId(form.category, categories),
  };
  const auctionData = {
    startingPrice: Number(form.startPrice),
    reservePrice: reserve ? Number(reserve) : null,
    minimumBidIncrement: Number(form.increment),
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(end).toISOString(),
  };
  const body = new FormData();
  body.append('listingData', JSON.stringify(listingData));
  body.append('auctionData', JSON.stringify(auctionData));
  form.images.forEach((image) => {
    if (image?.file) body.append('images', image.file);
  });
  form.videos.forEach((video) => {
    if (video?.file) body.append('videos', video.file);
  });
  return body;
}
