export const SHIP_STEPS = ['preparing', 'shipped', 'transit', 'delivered', 'completed'];
export const SHIP_ALL = [...SHIP_STEPS, 'cancelled'];
export const DAY = 24 * 3600 * 1000;
export const TABS = ['requests', 'awaiting', 'orders'];
export const IN_TAB = {
  requests: (o) => o.status === 'new' || o.status === 'rejected',
  awaiting: (o) => ['awaiting', 'expired', 'cancelled'].includes(o.status),
  orders: (o) => o.status === 'paid',
};
export const STATUS_OPTIONS = {
  requests: ['new', 'rejected'],
  awaiting: ['awaiting', 'expired', 'cancelled'],
  orders: SHIP_ALL,
};
export const TONES = {
  new: 'warn',
  awaiting: 'warn',
  pending: 'warn',
  rejected: 'bad',
  expired: 'bad',
  cancelled: 'bad',
  refunded: 'bad',
  paid: 'ok',
  preparing: 'warn',
  shipped: 'info',
  transit: 'info',
  delivered: 'ok',
  completed: 'ok',
};
export function clock(ms) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const p = (n) => String(n).padStart(2, '0');
  return `${p(Math.floor(t / 3600))}:${p(Math.floor((t % 3600) / 60))}:${p(t % 60)}`;
}
