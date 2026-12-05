'use client';

import { createContext, useContext } from 'react';
import { usePreferences } from './PreferencesProvider';
import { useUserNotifications } from '@/components/navbar/useUserNotifications';

const UserNotificationsContext = createContext(null);

export function UserNotificationsProvider({ children }) {
  const { lang } = usePreferences();
  const notifications = useUserNotifications(lang);
  return (
    <UserNotificationsContext.Provider value={notifications}>
      {children}
    </UserNotificationsContext.Provider>
  );
}

export function useUserNotificationsState() {
  const notifications = useContext(UserNotificationsContext);
  if (!notifications) {
    throw new Error(
      'useUserNotificationsState must be used inside <UserNotificationsProvider>.',
    );
  }
  return notifications;
}
