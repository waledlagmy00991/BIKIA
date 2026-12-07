'use client';

import { Toaster } from 'sonner';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import './toaster.css';

export default function AppToaster() {
  const { theme } = usePreferences();
  return (
    <Toaster
      theme={theme}
      position="bottom-right"
      closeButton
      visibleToasts={3}
      gap={12}
      offset={20}
    />
  );
}
