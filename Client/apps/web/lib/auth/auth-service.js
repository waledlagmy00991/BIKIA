import { forgotPassword, login, logout, register, resetPassword as confirmReset } from '@/api/auth';

const REGISTER_FIELDS = {
  'companyData.name': 'companyName',
  'companyData.email': 'companyEmail',
  'companyData.phone': 'companyPhone',
  'companyData.country': 'country',
  'companyData.city': 'city',
  'companyData.street': 'street',
  'companyData.description': 'description',
  interestIds: 'interestIds',
  customInterest: 'customInterest',
  'userData.name': 'firstName',
  'userData.email': 'email',
  'userData.phone': 'phone',
  'userData.password': 'password',
};

function registerFieldErrors(data) {
  const fields = {};
  for (const issue of Array.isArray(data?.errors) ? data.errors : []) {
    const field = REGISTER_FIELDS[(issue.path ?? []).join('.')];
    if (field && typeof issue.message === 'string') fields[field] ??= issue.message;
  }
  return fields;
}

function friendlyError(err, fallback = 'Something went wrong. Please try again.') {
  if (!err?.status) return 'Network error. Check your connection and try again.';
  if (err.status === 429) return 'Too many attempts. Please wait a moment and try again.';
  if (err.status >= 500) return 'The service is temporarily unavailable. Please try again shortly.';
  const msg = err.data?.message || err.message;
  return typeof msg === 'string' && msg.length > 0 && msg.length <= 200 ? msg : fallback;
}

export async function signIn({ email, password }) {
  try {
    await login({ email, password });
    return { ok: true };
  } catch (err) {
    if (!err?.status) {
      return { ok: false, network: true, error: 'Network error. Check your connection and try again.' };
    }
    if (err.status === 401) {
      return { ok: false, status: 401, error: 'Incorrect email or password.' };
    }
    if (err.status === 403) {
      return { ok: false, status: 403, error: friendlyError(err) };
    }
    return { ok: false, status: err.status, error: friendlyError(err) };
  }
}

export async function registerAccount(data) {
  const payload = {
    companyData: {
      name: data.companyName,
      email: data.companyEmail,
      phone: data.companyPhone,
      country: data.country,
      city: data.city,
      street: data.street,
      ...(data.description ? { description: data.description } : {}),
    },
    ...(Array.isArray(data.interestIds) && data.interestIds.length ? { interestIds: data.interestIds } : {}),
    ...(data.customInterest?.trim() ? { customInterest: data.customInterest.trim() } : {}),
    userData: {
      name: `${data.firstName} ${data.lastName}`.trim(),
      email: data.email,
      phone: data.phone,
      password: data.password,
      role: 'COMPANY_OWNER',
    },
  };

  try {
    await register(payload);
    return { ok: true, next: 'verify' };
  } catch (err) {
    if (!err?.status) {
      return { ok: false, error: 'Network error. Check your connection and try again.' };
    }
    const fields = registerFieldErrors(err.data);
    const message = friendlyError(err, 'Please check the details you entered and try again.');
    if (/user already exists/i.test(message)) {
      fields.email ??= 'An account with this email already exists. Try signing in instead.';
    }
    return { ok: false, status: err.status, error: message, fields };
  }
}

export async function requestPasswordReset({ email }) {
  try {
    await forgotPassword({ email });
    return { ok: true };
  } catch (err) {
    return { ok: false, status: err?.status, error: friendlyError(err) };
  }
}

export async function resetPassword({ token, password }) {
  try {
    await confirmReset(token, { newPassword: password });
    return { ok: true };
  } catch (err) {
    return { ok: false, status: err?.status, error: friendlyError(err) };
  }
}

export const signOut = logout;
