'use client';

import { useState } from 'react';
import { DashboardSection, EmptySection } from '../../shared/Header/Header';
import OverviewSection from '../../shared/sections/OverviewSection/OverviewSection';
import { sectionEmptyMessage } from '../../../config/dashboardConfig';
import BuyerDashboard from '../BuyerDashboard/BuyerDashboard';
import SellerDashboard from '../SellerDashboard/SellerDashboard';
import './BuyerSellerDashboard.css';

export default function BuyerSellerDashboard({
  title,
  roleLabel,
  activeSection,
  t,
  language,
  data,
  loading = false,
  error = '',
  handleApprove,
  handleDecline,
  handlePay,
  handleCancel,
}) {
  const [viewMode, setViewMode] = useState('all');

  if (activeSection === 'overview') {
    return (
      <DashboardSection title={title} subtitle={roleLabel}>
        <OverviewSection t={t} role="SELLER_BUYER" data={data} language={language} />
      </DashboardSection>
    );
  }

  if (activeSection === 'orders') {
    const showSeller = viewMode === 'all' || viewMode === 'seller';
    const showBuyer = viewMode === 'all' || viewMode === 'buyer';

    return (
      <div className="buyer-seller-dashboard">
        <div className="buyer-seller-tabs" role="group" aria-label={title}>
          <button
            type="button"
            className="buyer-seller-tab"
            aria-pressed={viewMode === 'all'}
            onClick={() => setViewMode('all')}
          >
            {t('common.all')}
          </button>
          <button
            type="button"
            className="buyer-seller-tab"
            aria-pressed={viewMode === 'seller'}
            onClick={() => setViewMode('seller')}
          >
            {t('dash.permissions.seller')}
          </button>
          <button
            type="button"
            className="buyer-seller-tab"
            aria-pressed={viewMode === 'buyer'}
            onClick={() => setViewMode('buyer')}
          >
            {t('dash.permissions.buyer')}
          </button>
        </div>

        <div className="buyer-seller-panels">
          {showSeller && (
            <SellerDashboard
              title={`${title} · ${t('dash.role.seller')}`}
              roleLabel={roleLabel}
              activeSection="orders"
              t={t}
              language={language}
              data={data}
              loading={loading}
              error={error}
              handleApprove={handleApprove}
              handleDecline={handleDecline}
            />
          )}
          {showBuyer && (
            <BuyerDashboard
              title={`${title} · ${t('dash.role.buyer')}`}
              roleLabel={roleLabel}
              activeSection="orders"
              t={t}
              language={language}
              data={data}
              loading={loading}
              error={error}
              handlePay={handlePay}
              handleCancel={handleCancel}
            />
          )}
        </div>
      </div>
    );
  }

  if (['listings', 'auctions'].includes(activeSection)) {
    return (
      <SellerDashboard
        title={title}
        roleLabel={roleLabel}
        activeSection={activeSection}
        t={t}
        language={language}
        data={data}
        loading={loading}
        error={error}
        handleApprove={handleApprove}
        handleDecline={handleDecline}
      />
    );
  }

  if (activeSection === 'wallet') {
    return (
      <BuyerDashboard
        title={title}
        roleLabel={roleLabel}
        activeSection="wallet"
        t={t}
        language={language}
        data={data}
        loading={loading}
        error={error}
        handlePay={handlePay}
        handleCancel={handleCancel}
      />
    );
  }

  return (
    <DashboardSection title={title} subtitle={roleLabel}>
      <EmptySection title={title} message={sectionEmptyMessage(activeSection, t)} t={t} />
    </DashboardSection>
  );
}
