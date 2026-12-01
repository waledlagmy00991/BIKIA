export const AUCTION_STATES = ['live', 'ending', 'upcoming', 'ended'];
export const AUCTION_SORTS = ['ending', 'newest', 'price-asc', 'price-desc'];
export const DEFAULT_AUCTION_SORT = 'ending';
export const MIN_STARTING_PRICE = 1000;
export const MIN_INCREMENT = 10;
export const AUCTION_TYPE = 'ascending-open';
export const AUCTION_SALE_MODE = 'whole-lot';
export const MIN_AUCTION_COMPANIES = 2;
export const AUCTION_EXTENSION_WINDOW_MS = 10 * 60 * 1000;
export const AUCTION_EXTENSION_MS = 30 * 60 * 1000;
export const WINNER_PAYMENT_WINDOW_MS = 24 * 60 * 60 * 1000;
export const SECOND_BIDDER_OFFER_WINDOW_MS = 24 * 60 * 60 * 1000;

export const AUCTION_SELLER_ACTIONS = {
  RELAUNCH: 'relaunch',
  CONVERT: 'convert',
  DO_NOT_RELIST: 'do-not-relist',
};

export const AUCTION_SETTLEMENT_STATES = {
  AWAITING_PAYMENT: 'awaiting-payment',
  SECOND_OFFER: 'second-offer',
  PAID: 'paid',
  SECOND_OFFER_ACCEPTED: 'second-offer-accepted',
  UNSOLD: 'unsold',
};

const ENDING_SOON_MS = 24 * 60 * 60 * 1000;

const fail = (code) => ({ ok: false, code });

const iso = (value) => new Date(value).toISOString();

function findParticipant(auction, participantId) {
  const participants = Array.isArray(auction?.participants) ? auction.participants : [];
  return participants.find((participant) => participant.companyId === participantId) ?? null;
}

function replaceParticipant(auction, participant) {
  const participants = Array.isArray(auction.participants) ? auction.participants : [];
  const remaining = participants.filter((item) => item.companyId !== participant.companyId);
  return [...remaining, participant];
}

function closingOutcome(auction, now) {
  if (auctionState(auction, now) !== 'ended') return 'open';
  if (!auctionCanStart(auction)) return 'not-enough-companies';

  const leader = rankAuctionParticipants(auction)[0];
  if (!leader || leader.amount == null) return 'no-bids';
  if (reserveNotMet(auction)) return 'reserve-not-met';
  return 'eligible';
}

function buildSettlement(auction) {
  const ranking = rankAuctionParticipants(auction);
  const winner = ranking[0];
  const secondBidder = ranking[1];
  const paymentDeadline = Date.parse(auction.endAt) + WINNER_PAYMENT_WINDOW_MS;

  return {
    status: AUCTION_SETTLEMENT_STATES.AWAITING_PAYMENT,
    winnerId: winner.companyId,
    winnerAmount: winner.amount,
    paymentDeadline: iso(paymentDeadline),
    winnerPaidAt: null,
    secondBidderId: secondBidder?.companyId ?? null,
    secondBidAmount: secondBidder?.amount ?? null,
    offerCreatedAt: null,
    offerDeadline: null,
    offerAcceptedAt: null,
    soldAmount: null,
    soldToId: null,
    newDepositCharged: false,
    closedAt: null,
  };
}

function forfeitDeposit(auction, participantId, now) {
  const participant = findParticipant(auction, participantId);
  if (!participant?.deposit) return auction.participants;

  const updated = {
    ...participant,
    deposit: {
      ...participant.deposit,
      status: 'forfeited',
      forfeitedAt: iso(now),
    },
  };
  return replaceParticipant(auction, updated);
}

export function auctionState(auction, now = Date.now()) {
  const start = Date.parse(auction.startAt);
  const end = Date.parse(auction.endAt);
  if (now < start) return 'upcoming';
  if (now >= end) return 'ended';
  return end - now <= ENDING_SOON_MS ? 'ending' : 'live';
}

export function isActive(state) {
  return state === 'live' || state === 'ending';
}

export function nextBid(auction) {
  const currentBid = Number(auction.currentBid ?? auction.startingPrice);
  const startingPrice = Number(auction.startingPrice);
  const hasBids = Number(auction.bids) > 0 || currentBid > startingPrice;
  return hasBids ? currentBid + Number(auction.increment) : startingPrice;
}

export function calculateAuctionDeposit(auction) {
  const startingPrice = Number(auction.startingPrice);
  const deposit = startingPrice * 0.075;
  return Math.max(100, Math.ceil(deposit / 100) * 100);
}

export function payAuctionDeposit(auction, { actorId, actorName, now = Date.now() }) {
  if (!actorId) return fail('auth');
  if (!isActive(auctionState(auction, now))) return fail('closed');

  const current = findParticipant(auction, actorId);
  if (current?.deposit?.status === 'forfeited') return fail('depositForfeited');
  if (current?.deposit?.status === 'held') return { ok: true, auction };

  const participant = {
    ...current,
    companyId: actorId,
    company: current?.company || actorName || actorId,
    amount: current?.amount ?? null,
    bids: current?.bids ?? 0,
    placedAt: current?.placedAt ?? null,
    deposit: {
      amount: calculateAuctionDeposit(auction),
      status: 'held',
      paidAt: iso(now),
      forfeitedAt: null,
    },
  };

  return { ok: true, auction: { ...auction, participants: replaceParticipant(auction, participant) } };
}

export function placeAuctionBid(auction, { actorId, actorName, amount, now = Date.now() }) {
  if (!actorId) return fail('auth');
  if (!isActive(auctionState(auction, now))) return fail('closed');

  const participant = findParticipant(auction, actorId);
  if (participant?.deposit?.status !== 'held') return fail('depositRequired');

  const bidAmount = Number(amount);
  if (!Number.isFinite(bidAmount)) return fail('invalidAmount');
  if (bidAmount < nextBid(auction)) return fail('belowMinimum');

  const previousEndAt = Date.parse(auction.endAt);
  const shouldExtend = previousEndAt - now <= AUCTION_EXTENSION_WINDOW_MS;
  const nextEndAt = shouldExtend ? previousEndAt + AUCTION_EXTENSION_MS : previousEndAt;
  const updatedParticipant = {
    ...participant,
    company: participant.company || actorName || actorId,
    amount: bidAmount,
    bids: Number(participant.bids ?? 0) + 1,
    placedAt: iso(now),
  };
  const extension = shouldExtend
    ? {
        bidderId: actorId,
        placedAt: iso(now),
        previousEndAt: iso(previousEndAt),
        endAt: iso(nextEndAt),
      }
    : null;
  const extensions = extension ? [...(auction.extensions ?? []), extension] : (auction.extensions ?? []);

  return {
    ok: true,
    extended: shouldExtend,
    auction: {
      ...auction,
      currentBid: bidAmount,
      bids: Number(auction.bids ?? 0) + 1,
      endAt: iso(nextEndAt),
      scheduledEndAt: auction.scheduledEndAt ?? auction.endAt,
      extensions,
      participants: replaceParticipant(auction, updatedParticipant),
    },
  };
}

export function reserveNotMet(auction) {
  return Boolean(auction.reservePrice) && Number(auction.currentBid) < Number(auction.reservePrice);
}

export function rankAuctionParticipants(auction) {
  const participants = Array.isArray(auction?.participants) ? auction.participants : [];
  const companies = new Map();

  for (const participant of participants) {
    const companyId = participant.companyId || participant.company;
    const amount = participant.amount == null ? null : Number(participant.amount);
    if (!companyId || companyId === auction?.sellerCompanyId) continue;

    const current = companies.get(companyId);
    if (!current || (amount ?? -1) > (current.amount ?? -1)) {
      companies.set(companyId, { ...participant, companyId, amount });
    }
  }

  return [...companies.values()]
    .sort((first, second) => (second.amount ?? -1) - (first.amount ?? -1))
    .map((participant, index) => ({ ...participant, rank: index + 1 }));
}

export function auctionCanStart(auction) {
  return rankAuctionParticipants(auction).length >= MIN_AUCTION_COMPANIES;
}

export function advanceAuctionSettlement(auction, now = Date.now()) {
  if (auctionState(auction, now) !== 'ended') return auction;

  let settlement = auction.settlement;
  let participants = auction.participants;
  if (!settlement) {
    if (closingOutcome(auction, now) !== 'eligible') return auction;
    settlement = buildSettlement(auction);
  }

  if (
    settlement.status === AUCTION_SETTLEMENT_STATES.AWAITING_PAYMENT &&
    now >= Date.parse(settlement.paymentDeadline)
  ) {
    participants = forfeitDeposit(auction, settlement.winnerId, now);
    if (settlement.secondBidderId && settlement.secondBidAmount != null) {
      settlement = {
        ...settlement,
        status: AUCTION_SETTLEMENT_STATES.SECOND_OFFER,
        offerCreatedAt: settlement.paymentDeadline,
        offerDeadline: iso(Date.parse(settlement.paymentDeadline) + SECOND_BIDDER_OFFER_WINDOW_MS),
      };
    } else {
      settlement = {
        ...settlement,
        status: AUCTION_SETTLEMENT_STATES.UNSOLD,
        closedAt: settlement.paymentDeadline,
      };
    }
  }

  if (settlement.status === AUCTION_SETTLEMENT_STATES.SECOND_OFFER && now >= Date.parse(settlement.offerDeadline)) {
    settlement = {
      ...settlement,
      status: AUCTION_SETTLEMENT_STATES.UNSOLD,
      closedAt: settlement.offerDeadline,
    };
  }

  if (settlement === auction.settlement && participants === auction.participants) return auction;
  return { ...auction, participants, settlement };
}

export function auctionOutcome(auction, now = Date.now()) {
  const settled = advanceAuctionSettlement(auction, now);
  const status = settled.settlement?.status;
  if (status === AUCTION_SETTLEMENT_STATES.PAID) return 'sold';
  if (status === AUCTION_SETTLEMENT_STATES.SECOND_OFFER_ACCEPTED) return 'sold';
  if (status === AUCTION_SETTLEMENT_STATES.AWAITING_PAYMENT) return 'awaiting-payment';
  if (status === AUCTION_SETTLEMENT_STATES.SECOND_OFFER) return 'second-offer';
  if (status === AUCTION_SETTLEMENT_STATES.UNSOLD) return 'unsold';
  return closingOutcome(settled, now);
}

export function auctionEndedWithoutSale(auction, now = Date.now()) {
  const outcome = auctionOutcome(auction, now);
  return ['not-enough-companies', 'no-bids', 'reserve-not-met', 'unsold'].includes(outcome);
}

export function auctionSellerDecision(auction, viewerId) {
  if (!viewerId || auction.creatorId !== viewerId) return null;
  return auction.sellerDecision ? { ...auction.sellerDecision } : null;
}

export function auctionSellerChoices(auction, viewerId, now = Date.now()) {
  if (!viewerId || auction.creatorId !== viewerId) return false;
  if (auction.sellerDecision?.action) return false;
  return auctionEndedWithoutSale(auction, now);
}

export function auctionWinner(auction, now = Date.now()) {
  const settled = advanceAuctionSettlement(auction, now);
  const outcome = auctionOutcome(settled, now);
  if (outcome === 'awaiting-payment') return findParticipant(settled, settled.settlement.winnerId);
  if (outcome !== 'sold') return null;
  return findParticipant(settled, settled.settlement.soldToId);
}

export function payAuctionWinner(auction, { actorId, now = Date.now() }) {
  const settled = advanceAuctionSettlement(auction, now);
  const settlement = settled.settlement;
  if (!settlement || settlement.status !== AUCTION_SETTLEMENT_STATES.AWAITING_PAYMENT) {
    return fail('invalidState');
  }
  if (settlement.winnerId !== actorId) return fail('notAllowed');
  if (now >= Date.parse(settlement.paymentDeadline)) return fail('expired');

  return {
    ok: true,
    auction: {
      ...settled,
      settlement: {
        ...settlement,
        status: AUCTION_SETTLEMENT_STATES.PAID,
        winnerPaidAt: iso(now),
        soldAmount: settlement.winnerAmount,
        soldToId: settlement.winnerId,
      },
    },
  };
}

export function acceptSecondBidderOffer(auction, { actorId, now = Date.now() }) {
  const settled = advanceAuctionSettlement(auction, now);
  const settlement = settled.settlement;
  if (!settlement || settlement.status !== AUCTION_SETTLEMENT_STATES.SECOND_OFFER) {
    return fail('invalidState');
  }
  if (settlement.secondBidderId !== actorId) return fail('notAllowed');
  if (now >= Date.parse(settlement.offerDeadline)) return fail('expired');

  return {
    ok: true,
    auction: {
      ...settled,
      settlement: {
        ...settlement,
        status: AUCTION_SETTLEMENT_STATES.SECOND_OFFER_ACCEPTED,
        offerAcceptedAt: iso(now),
        soldAmount: settlement.secondBidAmount,
        soldToId: settlement.secondBidderId,
        newDepositCharged: false,
      },
    },
  };
}

export function auctionViewerDeposit(auction, viewerId) {
  if (!viewerId) return null;
  const participant = findParticipant(auction, viewerId);
  return participant?.deposit ? { ...participant.deposit } : null;
}

export function auctionViewerSettlement(auction, viewerId, now = Date.now()) {
  if (!viewerId) return null;
  const settled = advanceAuctionSettlement(auction, now);
  const settlement = settled.settlement;
  if (!settlement) return null;

  if (settlement.status === AUCTION_SETTLEMENT_STATES.AWAITING_PAYMENT && settlement.winnerId === viewerId) {
    return { role: 'winner', amount: settlement.winnerAmount, deadline: settlement.paymentDeadline };
  }
  if (settlement.status === AUCTION_SETTLEMENT_STATES.SECOND_OFFER && settlement.secondBidderId === viewerId) {
    return {
      role: 'second-bidder',
      amount: settlement.secondBidAmount,
      deadline: settlement.offerDeadline,
      depositReused: true,
    };
  }
  if (settlement.status === AUCTION_SETTLEMENT_STATES.PAID && settlement.soldToId === viewerId) {
    return { role: 'paid', amount: settlement.soldAmount };
  }
  if (settlement.status === AUCTION_SETTLEMENT_STATES.SECOND_OFFER_ACCEPTED && settlement.soldToId === viewerId) {
    return { role: 'offer-accepted', amount: settlement.soldAmount };
  }
  return null;
}

export function publicAuction(auction) {
  const visible = { ...auction };
  delete visible.participants;
  delete visible.settlement;
  delete visible.extensions;
  delete visible.reservePrice;
  delete visible.creatorId;
  delete visible.sellerDecision;
  return {
    ...visible,
    participantCount: rankAuctionParticipants(auction).length,
    extensionCount: auction.extensions?.length ?? 0,
  };
}

export function parseAuctionFilters(params = {}) {
  const state = typeof params.state === 'string' && AUCTION_STATES.includes(params.state) ? params.state : '';
  const category = typeof params.category === 'string' ? params.category.slice(0, 60) : '';
  const sort = AUCTION_SORTS.includes(params.sort) ? params.sort : DEFAULT_AUCTION_SORT;
  return { state, category, sort };
}

const SORTERS = {
  ending: (first, second) => Date.parse(first.endAt) - Date.parse(second.endAt),
  newest: (first, second) => Date.parse(second.startAt) - Date.parse(first.startAt),
  'price-asc': (first, second) => Number(first.currentBid) - Number(second.currentBid),
  'price-desc': (first, second) => Number(second.currentBid) - Number(first.currentBid),
};

export function filterAuctions(list, filters, now = Date.now()) {
  return list
    .filter((auction) => {
      const state = auctionState(auction, now);
      const stateOk = !filters.state || (filters.state === 'live' ? isActive(state) : state === filters.state);
      const categoryOk = !filters.category || auction.category === filters.category;
      return stateOk && categoryOk;
    })
    .sort(SORTERS[filters.sort] ?? SORTERS[DEFAULT_AUCTION_SORT]);
}

export const auctionCategories = (list) => [...new Set(list.map((auction) => auction.category))].sort();
