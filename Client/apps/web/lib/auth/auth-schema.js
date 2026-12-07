import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email address.').email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.').min(8, 'Use at least 8 characters.'),
  remember: z.boolean().default(false),
});

const email = z
  .string()
  .trim()
  .min(1, 'Enter your email address.')
  .max(254, 'That email address is too long.')
  .email('Enter a valid email address.');

export const newPassword = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(128, 'Password must be 128 characters or fewer.')
  .regex(/\p{L}/u, 'Include at least one letter.')
  .regex(/\p{N}/u, 'Include at least one number.');

export const PASSWORD_RULES = [
  { id: 'len', label: 'At least 8 characters', test: (password) => password.length >= 8 },
  { id: 'letter', label: 'A letter', test: (password) => /\p{L}/u.test(password) },
  { id: 'number', label: 'A number', test: (password) => /\p{N}/u.test(password) },
];

const mismatch = { path: ['confirmPassword'], message: 'Passwords do not match.' };
const matching = (data) => data.password === data.confirmPassword;

const requiredText = (what, max) =>
  z.string().trim().min(1, `Enter your ${what}.`).max(max, `That ${what} is too long.`);

export function firstErrors(issues, keys) {
  const errors = {};
  for (const issue of issues) {
    const field = issue.path[0];
    if (!keys || keys.includes(field)) errors[field] ??= issue.message;
  }
  return errors;
}

export function normalizePhone(input) {
  const rawText = String(input ?? '').trim();
  if (!/^\+[\d\s().-]+$/.test(rawText)) return null;
  const digits = rawText.replace(/\D/g, '');
  if (!/^[1-9]\d{7,14}$/.test(digits)) return null;
  if (digits.startsWith('20')) {
    const localNumber = egyptianLocal(digits.slice(2));
    return localNumber ? `+20${localNumber}` : null;
  }
  return `+${digits}`;
}

function egyptianLocal(localNumber) {
  const trimmed = localNumber.startsWith('0') ? localNumber.slice(1) : localNumber;
  return /^1\d{9}$/.test(trimmed) ? trimmed : null;
}

export const PHONE_HINT = 'Enter a valid phone number with country code, for example +20 100 123 4567.';

export const ACCOUNT_FIELDS = ['firstName', 'lastName', 'phone', 'email', 'password', 'confirmPassword'];

export const COMPANY_FIELDS = [
  'companyName',
  'companyEmail',
  'companyPhone',
  'country',
  'city',
  'street',
  'description',
  'interestIds',
  'customInterest',
];

const phone = (what) =>
  z
    .string()
    .trim()
    .min(1, `Enter ${what}.`)
    .refine((value) => normalizePhone(value) !== null, PHONE_HINT)
    .transform((value) => normalizePhone(value));

export const registerSchema = z
  .object({
    firstName: requiredText('first name', 60),
    lastName: requiredText('last name', 60),
    email,
    phone: phone('your phone number'),
    password: newPassword,
    confirmPassword: z.string().min(1, 'Confirm your password.'),

    companyName: requiredText('company name', 120),
    companyEmail: email,
    companyPhone: phone('a company phone number'),
    country: requiredText('country', 60),
    city: requiredText('city', 60),
    street: requiredText('street', 160),
    description: z.string().trim().max(1000, 'That description is too long.').optional().default(''),
    interestIds: z.array(z.string()).optional().default([]),
    customInterest: z.string().trim().max(120, 'That interest is too long.').optional().default(''),
  })
  .refine(matching, mismatch)
  .refine((data) => data.interestIds.length > 0 || data.customInterest.trim().length >= 2, {
    path: ['interestIds'],
    message: 'Select at least one interest.',
  });

export const forgotSchema = z.object({ email });

export const resetSchema = z
  .object({
    token: z.string().regex(/^[A-Za-z0-9_-]{20,512}$/, 'This reset link is not valid.'),
    password: newPassword,
    confirmPassword: z.string().min(1, 'Confirm your password.'),
  })
  .refine(matching, mismatch);
