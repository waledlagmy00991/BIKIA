import { get, post } from './client';

export function getWalletSummary() {
  return get('/coin-purchases/wallet');
}

export function createCoinPurchase(amountEgp) {
  return post('/coin-purchases', { amountEgp });
}

export function getCoinPurchaseStatus(purchaseId) {
  return get(`/coin-purchases/${encodeURIComponent(purchaseId)}`);
}

export function confirmMockPayment(purchaseId, outcome = 'success') {
  return post(`/mock-payments/${encodeURIComponent(purchaseId)}`, { outcome });
}

export function lookupTransferRecipient(email) {
  return get(`/wallet-transfers/lookup?email=${encodeURIComponent(email)}`);
}

export function createWalletTransfer(payload) {
  return post('/wallet-transfers', payload);
}
