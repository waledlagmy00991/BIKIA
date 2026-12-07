import { useState } from 'react';
import { DashboardSection, EmptySection } from '../../shared/Header/Header';
import { sectionEmptyMessage } from '../../../config/dashboardConfig';
import { ManagementPanel } from '../WebsiteAdminDashboard/WebsiteAdminDashboard';
import SupportOverview from './SupportOverview';
import SupportTickets from './SupportTickets';
import SupportInterests from './SupportInterests';
import './support.css';

const MGMT_SECTIONS = {
  mgmtUsers: 'users',
  mgmtCompanies: 'companies',
  mgmtListings: 'listings',
  mgmtOrders: 'orders',
  mgmtAuctions: 'auctions',
  mgmtRequests: 'requests',
  mgmtVerification: 'verification',
};

export default function SupportDashboard({ title, activeSection, t, language, onNavigate }) {
  const [focusTicket, setFocusTicket] = useState(null);

  const openTicket = (ticket) => {
    setFocusTicket(ticket);
    onNavigate?.('tickets');
  };

  if (activeSection === 'tickets') {
    return (
      <DashboardSection title={title}>
        <SupportTickets
          t={t}
          language={language}
          focusTicket={focusTicket}
          onFocusHandled={() => setFocusTicket(null)}
        />
      </DashboardSection>
    );
  }

  if (activeSection === 'interests') {
    return (
      <DashboardSection title={title}>
        <SupportInterests t={t} language={language} />
      </DashboardSection>
    );
  }

  if (MGMT_SECTIONS[activeSection]) {
    return (
      <DashboardSection title={title}>
        <ManagementPanel section={MGMT_SECTIONS[activeSection]} />
      </DashboardSection>
    );
  }

  return (
    <DashboardSection title={title}>
      {activeSection === 'overview' ? (
        <SupportOverview t={t} language={language} onOpenTicket={openTicket} />
      ) : (
        <EmptySection title={title} message={sectionEmptyMessage(activeSection, t)} t={t} />
      )}
    </DashboardSection>
  );
}
