import { translate } from './dictionaries';

const MESSAGE_KEYS = {
  'Enter your email address.': 'auth.err.emailRequired',
  'Enter a valid email address.': 'auth.err.emailInvalid',
  'Enter your password.': 'login.err.passRequired',
  'Use at least 8 characters.': 'login.err.passShort',
  'That email address is too long.': 'auth.err.emailLong',
  'Enter your first name.': 'auth.err.firstName',
  'That first name is too long.': 'auth.err.firstNameLong',
  'Enter your last name.': 'auth.err.lastName',
  'That last name is too long.': 'auth.err.lastNameLong',
  'Enter your company name.': 'auth.err.companyName',
  'That company name is too long.': 'auth.err.companyNameLong',
  'Enter your country.': 'auth.err.country',
  'That country is too long.': 'auth.err.countryLong',
  'Enter your city.': 'auth.err.city',
  'That city is too long.': 'auth.err.cityLong',
  'Enter your street.': 'auth.err.street',
  'That street is too long.': 'auth.err.streetLong',
  'Your account is not active yet. Check your email for the verification link.': 'auth.err.inactive',
  'Your account is not active': 'auth.err.inactive',
  'Your account is inactive. An admin will activate your account soon.': 'auth.err.inactiveAdmin',
  'That description is too long.': 'auth.err.descriptionLong',
  'Enter your phone number.': 'auth.err.phoneRequired',
  'Enter a company phone number.': 'auth.err.companyPhoneRequired',
  'Enter a valid phone number with country code, for example +20 100 123 4567.': 'auth.err.phoneInvalid',
  'Password must be at least 8 characters.': 'auth.err.pwShort',
  'Password must be 128 characters or fewer.': 'auth.err.pwLong',
  'Include at least one letter.': 'auth.err.pwLetter',
  'Include at least one number.': 'auth.err.pwNumber',
  'Confirm your password.': 'auth.err.confirmRequired',
  'Passwords do not match.': 'auth.err.mismatch',
  'Choose whether you are buyer or seller.': 'auth.err.accountType',
  'This reset link is not valid.': 'auth.err.token',
  'An account with this email already exists. Try signing in instead.': 'auth.err.exists',
  'Too many attempts. Please wait a moment and try again.': 'auth.err.tooMany',
  'Authentication is not configured.': 'auth.err.notConfigured',
  'Authentication service unavailable.': 'auth.err.authUnavailable',
  'The service is temporarily unavailable. Please try again shortly.': 'auth.err.unavailable',
  'Network error. Check your connection and try again.': 'auth.err.network',
  'Something went wrong. Please try again.': 'auth.err.generic',
  'Please check the form and try again.': 'auth.err.checkForm',
  'Please check the details you entered and try again.': 'auth.err.checkDetails',
  'Invalid request.': 'auth.err.invalidRequest',
  'This reset link is invalid or has expired. Please request a new one.': 'auth.err.invalidLink',
  'That password is not acceptable. Please choose a different one.': 'auth.err.pwWeak',
};

export function localizeMessage(lang, message) {
  if (!message || lang === 'en') return message;
  const key = MESSAGE_KEYS[message];
  return key ? translate(lang, key) : message;
}

export function localizeFields(lang, fields) {
  if (!fields || lang === 'en') return fields;
  const out = {};
  for (const [field, message] of Object.entries(fields)) out[field] = localizeMessage(lang, message);
  return out;
}
