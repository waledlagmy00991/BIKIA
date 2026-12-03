'use client';

import FlairButton from '@bikia/ui/FlairButton';
import { useLoginGate } from '@/components/auth/LoginGate';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { useCreateEligibility } from '@/lib/auth/client';

const LOCK_ICON = (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
);

const PLUS_ICON = (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export default function CreateListingButton({ className }) {
  const gate = useLoginGate();
  const { t } = usePreferences();
  const eligibility = useCreateEligibility();

  const onClick = (e) => {
    if (gate && !gate.requireLogin('create')) e.preventDefault();
  };

  if (eligibility.status === 'done' && !eligibility.allowed) {
    const note = t(eligibility.reason === 'role' ? 'listings.lockedRole' : 'listings.lockedVerification');
    return (
      <span title={note} aria-label={note} style={{ display: 'inline-flex' }}>
        <FlairButton className={className} disabled>
          {LOCK_ICON}
          {t('listings.create')}
        </FlairButton>
      </span>
    );
  }

  return (
    <FlairButton href="/listings/new" className={className} onClick={onClick}>
      {PLUS_ICON}
      {t('listings.create')}
    </FlairButton>
  );
}
