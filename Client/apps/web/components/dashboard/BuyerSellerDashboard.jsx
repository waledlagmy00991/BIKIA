'use client';

import { useState } from 'react';

export function BuyerSellerOrdersView({ label, allLabel, sellerLabel, buyerLabel, sellerNode, buyerNode }) {
  const [mode, setMode] = useState('all');
  const showSeller = mode === 'all' || mode === 'seller';
  const showBuyer = mode === 'all' || mode === 'buyer';

  return (
    <div className="db-buyerSellerView">
      <div className="db-roleTabs" role="group" aria-label={label}>
        <button type="button" className="db-roleTab" aria-pressed={mode === 'all'} onClick={() => setMode('all')}>
          {allLabel}
        </button>
        <button type="button" className="db-roleTab" aria-pressed={mode === 'seller'} onClick={() => setMode('seller')}>
          {sellerLabel}
        </button>
        <button type="button" className="db-roleTab" aria-pressed={mode === 'buyer'} onClick={() => setMode('buyer')}>
          {buyerLabel}
        </button>
      </div>
      {showSeller && (
        <div className="db-rolePane">
          {mode === 'all' && <h3 className="db-rolePaneTitle">{sellerLabel}</h3>}
          {sellerNode}
        </div>
      )}
      {showBuyer && (
        <div className="db-rolePane">
          {mode === 'all' && <h3 className="db-rolePaneTitle">{buyerLabel}</h3>}
          {buyerNode}
        </div>
      )}
    </div>
  );
}

export default function BuyerSellerDashboard({
  header,
  statsGrid,
  performanceChart,
  monthlyActivity,
  recentActivity,
  incomingRequests,
  buyerOrdersPreview,
}) {
  return (
    <div className="db-root">
      {header}
      {statsGrid}
      {performanceChart}
      {monthlyActivity}
      <div className="db-twoCol">
        {recentActivity}
        {incomingRequests}
      </div>
      {buyerOrdersPreview}
    </div>
  );
}
