import { get, post } from './client';

export function uploadVerificationDocuments(formData) {
  return post('/company-verification/documents', formData);
}

export function getMyVerification() {
  return get('/company-verification/me');
}
