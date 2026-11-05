import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email address.').email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.').min(8, 'Use at least 8 characters.'),
  remember: z.boolean().default(false),
});

/* shared schemas: the forms and the API routes validate with the same rules */
const email = z.string().trim().min(1, 'Enter your email address.').max(254, 'That email address is too long.').email('Enter a valid email address.');

/** At least 8 characters with a letter and a number (Unicode-aware). */
export const newPassword = z.string()
  .min(8, 'Password must be at least 8 characters.')
  .max(128, 'Password must be 128 characters or fewer.')
  .regex(/\p{L}/u, 'Include at least one letter.')
  .regex(/\p{N}/u, 'Include at least one number.');

export const PASSWORD_RULES = [
  { id: 'len', label: 'At least 8 characters', test: (p) => p.length >= 8 },
  { id: 'letter', label: 'A letter', test: (p) => /\p{L}/u.test(p) },
  { id: 'number', label: 'A number', test: (p) => /\p{N}/u.test(p) },
];

const mismatch = { path: ['confirmPassword'], message: 'Passwords do not match.' };
const matching = (d) => d.password === d.confirmPassword;

/** Required free text: trimmed, non-empty, length-capped. */
const requiredText = (what, max) => z.string().trim().min(1, `Enter your ${what}.`).max(max, `That ${what} is too long.`);

/** First message per field, in the order the issues came; `keys` keeps only those fields. */
export function firstErrors(issues, keys) {
  const out = {};
  for (const i of issues) { const k = i.path[0]; if (!keys || keys.includes(k)) out[k] ??= i.message; }
  return out;
}

/** International phone (E.164): returns the cleaned form, or null if it looks invalid. */
export function normalizePhone(input) {
  const text = String(input ?? '').trim();
  if (!/^\+[\d\s().-]+$/.test(text)) return null;
  const digits = text.replace(/\D/g, '');
  if (!/^[1-9]\d{7,14}$/.test(digits)) return null; // country codes never start with 0; 8-15 digits in total
  if (digits.startsWith('20')) {
    const local = egyptianLocal(digits.slice(2));
    return local ? `+20${local}` : null; // the trunk "0" people often type is dropped from the stored number
  }
  return `+${digits}`;
}

/** Egyptian local number: 10 digits starting with "1", or null. */
function egyptianLocal(local) {
  const trimmed = local.startsWith('0') ? local.slice(1) : local;
  return /^1\d{9}$/.test(trimmed) ? trimmed : null;
}

export const PHONE_HINT = 'Enter a valid phone number with country code, for example +20 100 123 4567.';

/** The roles offered at sign-up. */
export const ACCOUNT_TYPES = [
  { value: 'buyer', label: 'Buyer — I want to source scrap' },
  { value: 'seller', label: 'Seller — I want to list scrap' },
];

/** The step-1 fields, in the order they appear (also the order focus moves to the first error). */
export const ACCOUNT_FIELDS = ['firstName', 'lastName', 'phone', 'accountType', 'email', 'password', 'confirmPassword'];

/** The step-2 fields (company details), in the same order. */
export const COMPANY_FIELDS = ['companyName', 'companyEmail', 'companyPhone', 'country', 'city', 'street', 'description'];

export const registerSchema = z.object({
  firstName: requiredText('first name', 60),
  lastName: requiredText('last name', 60),
  email,
  accountType: z.enum(['buyer', 'seller'], { message: 'Choose whether you are buyer or seller.' }),
  phone: z.string().trim().min(1, 'Enter your phone number.').refine((v) => normalizePhone(v) !== null, PHONE_HINT).transform((v) => normalizePhone(v)),
  password: newPassword,
  confirmPassword: z.string().min(1, 'Confirm your password.'),
  // step 2: company details; street and description are optional
  companyName: requiredText('company name', 120),
  companyEmail: email,
  companyPhone: z.string().trim().min(1, 'Enter a company phone number.').refine((v) => normalizePhone(v) !== null, PHONE_HINT).transform((v) => normalizePhone(v)),
  country: requiredText('country', 60),
  city: requiredText('city', 60),
  street: z.string().trim().max(160, 'That street is too long.').optional().default(''),
  description: z.string().trim().max(1000, 'That description is too long.').optional().default(''),
}).refine(matching, mismatch);

export const forgotSchema = z.object({ email });

/** the token is opaque; only its shape is checked here */
export const resetSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{20,512}$/, 'This reset link is not valid.'),
  password: newPassword,
  confirmPassword: z.string().min(1, 'Confirm your password.'),
}).refine(matching, mismatch);

