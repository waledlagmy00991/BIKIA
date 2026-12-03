'use client';

import { useState } from 'react';
import { useSellerT } from '../useSellerT';
import SellerOrders from './SellerOrders';
import styles from './SellerOrders.module.css';

export default function OrdersHub({ children }) {
  const { s } = useSellerT('sellerOrd');
  const [view, setView] = useState('buyer');
  return (
    <>
      <div className={styles.tabs} role="tablist" style={{ marginBlockStart: 18 }}>
        {['buyer', 'seller'].map((v) => (
          <button key={v} type="button" role="tab" aria-selected={view === v} className={`${styles.tab} ${view === v ? styles.tabOn : ''}`} onClick={() => setView(v)}>
            {s(`hub_${v}`)}
          </button>
        ))}
      </div>
      {view === 'buyer' ? children : <SellerOrders />}
    </>
  );
}
