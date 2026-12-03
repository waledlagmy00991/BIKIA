import { useState } from 'react';
import { createTranslator } from '@bikia/i18n/dictionaries';
import PageHeader from './components/PageHeader';
import HubTabs from './components/HubTabs';
import SellerOrders from './SellerOrders';

// Full page body as in the screenshots: title + subtitle, "My purchases / Seller orders" switch, then the orders UI.
// `children` = your own "My purchases" (buyer) view, optional. Remaining props go to <SellerOrders />.
export default function SellerOrdersPage({ children = null, lang = 'en', defaultView = 'seller', ...ordersProps }) {
  const { s } = createTranslator(lang, 'ord');
  const [view, setView] = useState(defaultView);
  return (
    <main className="so-page">
      <PageHeader title={s('pageTitle')} subtitle={s('pageSub')} />
      <HubTabs view={view} onChange={setView} labels={{ buyer: s('hub_buyer'), seller: s('hub_seller') }} />
      {view === 'buyer' ? children : <SellerOrders lang={lang} {...ordersProps} />}
    </main>
  );
}
