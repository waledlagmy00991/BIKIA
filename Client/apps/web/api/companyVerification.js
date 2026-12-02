import { get, post } from './client';

export function uploadVerificationDocuments(formData) {
  return post('/auth/company-verification/documents', formData);
}

export function getMyVerification() {
  return get('/auth/company-verification/me');
}
