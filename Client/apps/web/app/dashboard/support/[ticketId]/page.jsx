'use client';

import { useParams } from 'next/navigation';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import SupportTicketClient from '@/components/support/SupportTicketClient';

export default function SupportTicketPage() {
  const { t } = usePreferences();
  const { ticketId } = useParams();
  return (
    <main className="dash">
      <h1>{t('support.title')}</h1>
      <p className="dash-sub">{t('support.sub')}</p>
      <SupportTicketClient ticketId={ticketId} />
    </main>
  );
}
