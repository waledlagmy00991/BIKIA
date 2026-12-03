export const REQUEST_STATUS = {
  PENDING: 'pending',
  ACCEPTED: 'accepted',
  REJECTED: 'rejected',
  EXPIRED: 'expired',
  PAID: 'paid',
  CANCELLED: 'cancelled',
};

export const STATUS_LIST = Object.values(REQUEST_STATUS);
export const PAYMENT_WINDOW_MS = 48 * 3600_000;
export const NOTE_MAX = 500;

export function acceptedDeadline(request) {
  if (!request?.acceptedAt) return null;
  return new Date(request.acceptedAt).getTime() + PAYMENT_WINDOW_MS;
}

export function isOverdue(request, now = Date.now()) {
  const deadline = acceptedDeadline(request);
  return request?.status === REQUEST_STATUS.ACCEPTED && deadline !== null && deadline <= now;
}

export function canRespond(request) {
  return request?.status === REQUEST_STATUS.PENDING;
}

export function canPay(request, now = Date.now()) {
  return request?.status === REQUEST_STATUS.ACCEPTED && !isOverdue(request, now);
}

export function reservesQuantity(request) {
  return request?.status === REQUEST_STATUS.ACCEPTED || request?.status === REQUEST_STATUS.PAID;
}

export function reservedQuantity(listingRequests) {
  return listingRequests
    .filter((request) => reservesQuantity(request))
    .reduce((total, request) => total + Number(request.acceptedQuantity ?? request.quantity ?? 0), 0);
}
