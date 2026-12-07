'use client';

import { toast } from 'sonner';
import LiveToast, { LIVE_TYPES } from './LiveToast';
import { isSupportNotification } from '@/components/navbar/notification-view';

let counter = 0;

const BID_PATTERN = /bid|offer/i;
const PAYMENT_PATTERN = /payment|wallet|deposit|coin|paid|payout/i;
const ORDER_PATTERN = /order|purchase|delivery|shipping|request|dispute/i;
const ERROR_PATTERN = /error|fail|reject|cancel|forfeit|expired/i;
const SUCCESS_PATTERN = /success|approved|completed|resolved|verified|delivered/i;

export function liveTypeFor(notification) {
  if (!notification) return 'info';
  if (isSupportNotification(notification)) return 'message';
  const type = String(notification.type ?? '');
  const resourceType = String(notification.resourceType ?? '').toLowerCase();
  if (ERROR_PATTERN.test(type) || ERROR_PATTERN.test(resourceType)) return 'error';
  if (SUCCESS_PATTERN.test(type)) return 'success';
  if (resourceType === 'auction' || BID_PATTERN.test(type)) return 'bid';
  if (
    PAYMENT_PATTERN.test(type) ||
    ['auctiondeposit', 'coinpurchase', 'wallettransaction', 'wallet'].includes(resourceType)
  )
    return 'payment';
  if (
    ORDER_PATTERN.test(type) ||
    ['order', 'orderdispute', 'purchaserequest', 'inspectionrequest', 'dispute'].includes(resourceType)
  )
    return 'order';
  if (/chat|message/i.test(type) || (resourceType === 'order' && /chat/i.test(type))) return 'message';
  return 'info';
}

export function notify(payload = {}) {
  const { id, type = 'info', title = '', message = '', duration, action, onDismiss } = payload;

  if (!message && !title) return null;

  const toastId = id ?? `ln-${Date.now()}-${counter++}`;
  return toast.custom(
    (t) => (
      <LiveToast
        id={t ?? toastId}
        type={LIVE_TYPES[type] ? type : 'info'}
        title={title}
        message={message}
        action={action}
        duration={duration}
        onDismiss={onDismiss}
      />
    ),
    { id: toastId, duration: Infinity, unstyled: true },
  );
}

export const notifySuccess = (message, opts = {}) => notify({ ...opts, type: 'success', message });
export const notifyError = (message, opts = {}) => notify({ ...opts, type: 'error', message });
export const notifyWarning = (message, opts = {}) => notify({ ...opts, type: 'warning', message });
export const notifyInfo = (message, opts = {}) => notify({ ...opts, type: 'info', message });
export const notifyMessage = (message, opts = {}) => notify({ ...opts, type: 'message', message });
export const notifyBid = (message, opts = {}) => notify({ ...opts, type: 'bid', message });
export const notifyOrder = (message, opts = {}) => notify({ ...opts, type: 'order', message });
export const notifyPayment = (message, opts = {}) => notify({ ...opts, type: 'payment', message });

export function notifyFromSocket(payload = {}) {
  return notify({
    type: payload.type ?? 'info',
    title: payload.title ?? '',
    message: payload.message ?? payload.body ?? '',
    action: payload.action,
    duration: payload.duration,
  });
}
