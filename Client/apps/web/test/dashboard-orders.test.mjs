import test from 'node:test';
import assert from 'node:assert/strict';
import { getBuyerAuctionSourceId, getBuyerOrderAction } from '../components/dashboard/buyer-order-utils.js';

test('buyer auction actions use the auction ID, not the related order ID', () => {
  const order = {
    id: 'order-id',
    auctionId: 'auction-id',
    orderKind: 'auction',
  };

  assert.equal(getBuyerAuctionSourceId(order), 'auction-id');
  assert.deepEqual(getBuyerOrderAction(order), {
    kind: 'auction',
    sourceId: 'auction-id',
  });
});
