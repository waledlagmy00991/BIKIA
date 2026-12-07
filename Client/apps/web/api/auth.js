import { clearAccessToken, del, get, patch, post, setAccessToken } from './client';

export async function login({ email, password }) {
  const result = await post('/auth/login', { email, password }, { auth: false });
  const token = result?.data?.accessToken;
  if (token) setAccessToken(token);
  return result;
}

export function register(payload) {
  return post('/auth/register', payload, { auth: false });
}

export async function logout() {
  try {
    return await post('/auth/logout', undefined, { auth: false });
  } finally {
    clearAccessToken();
  }
}

export function getMe() {
  return get('/auth/me');
}

export function getSession() {
  return get('/auth/me');
}

export function updateProfile(payload) {
  return patch('/auth/profile', payload);
}

export function getProfileInterests() {
  return get('/auth/profile/interests');
}

export function updateProfileInterests(payload) {
  return patch('/auth/profile/interests', payload);
}

export function requestProfileInterest(name) {
  return post('/auth/profile/interests/requests', { name });
}

export function updateCompanyProfile(payload) {
  return patch('/auth/company/profile', payload);
}

export function getCompanyMembers() {
  return get('/auth/company/members');
}

export function updateCompanyMember(memberId, payload) {
  return patch(`/auth/company/members/${encodeURIComponent(memberId)}`, payload);
}

export function removeCompanyMember(memberId) {
  return del(`/auth/company/members/${encodeURIComponent(memberId)}`);
}

export function uploadAvatar(file) {
  const formData = new FormData();
  formData.append('avatar', file);
  return post('/auth/profile/avatar', formData);
}

export function verifyEmail(token) {
  return get(`/auth/verify-email?token=${encodeURIComponent(token)}`, { auth: false });
}

export function forgotPassword({ email }) {
  return post('/auth/forget-password', { email }, { auth: false });
}

export function resetPassword(token, { newPassword }) {
  return post(`/auth/reset-password?token=${encodeURIComponent(token)}`, { newPassword }, { auth: false });
}

export function getAddresses() {
  return get('/auth/addresses');
}

export function createAddress(payload) {
  return post('/auth/addresses', payload);
}

export function updateAddress(addressId, payload) {
  return patch(`/auth/addresses/${encodeURIComponent(addressId)}`, payload);
}

export function setDefaultAddress(addressId) {
  return patch(`/auth/addresses/${encodeURIComponent(addressId)}/default`, {});
}

export function deleteAddress(addressId) {
  return del(`/auth/addresses/${encodeURIComponent(addressId)}`);
}
