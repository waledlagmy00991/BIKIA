export const INSPECTION_STATUS = {
  IN_PROGRESS: 'in-progress',
  COMPLETED: 'completed',
};

export const INSPECTION_FEE = 200;

const fail = (code) => ({ ok: false, code });
const iso = (value) => new Date(value).toISOString();

export function inspectionFee() {
  return INSPECTION_FEE;
}

export function createInspection({ listingId, auctionId, buyerId, sellerId, now = Date.now() }) {
  const target = listingId ? { listingId: String(listingId) } : auctionId ? { auctionId: String(auctionId) } : null;
  if (!target || !buyerId) return fail('auth');

  return {
    ok: true,
    inspection: {
      ...target,
      sellerId: String(sellerId),
      buyerId: String(buyerId),
      fee: inspectionFee(),
      status: INSPECTION_STATUS.IN_PROGRESS,
      requestedAt: iso(now),
      paidAt: iso(now),
      completedAt: null,
    },
  };
}

export function completeInspection(inspection, { actorId, now = Date.now() }) {
  if (!inspection) return fail('notFound');
  if (!actorId) return fail('auth');
  if (inspection.sellerId !== actorId) return fail('notAllowed');
  if (inspection.status === INSPECTION_STATUS.COMPLETED) return { ok: true, inspection };
  if (inspection.status !== INSPECTION_STATUS.IN_PROGRESS) return fail('invalidState');

  return {
    ok: true,
    inspection: {
      ...inspection,
      status: INSPECTION_STATUS.COMPLETED,
      completedAt: iso(now),
    },
  };
}
