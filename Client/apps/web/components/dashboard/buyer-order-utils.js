export function getBuyerAuctionSourceId(order) {
  return String(order?.auctionId ?? order?.sourceId ?? order?.id ?? '');
}

export function getBuyerOrderAction(order) {
  if (order?.auctionId || order?.orderKind === 'auction' || order?.kind === 'auction') {
    return {
      kind: 'auction',
      sourceId: getBuyerAuctionSourceId(order),
    };
  }

  return {
    kind: order?.orderKind ?? order?.kind ?? 'listing',
    sourceId: String(order?.sourceId ?? order?.id ?? ''),
  };
}
