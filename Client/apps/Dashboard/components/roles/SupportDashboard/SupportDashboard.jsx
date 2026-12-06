import { useState } from 'react';
import { DashboardSection, EmptySection } from '../../shared/Header/Header';
import { sectionEmptyMessage } from '../../../config/dashboardConfig';
import SupportOverview from './SupportOverview';
import SupportTickets from './SupportTickets';
import './support.css';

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
