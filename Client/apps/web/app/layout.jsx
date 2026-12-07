import './globals.css';
import { DIRS, THEME_COOKIE } from '@bikia/i18n/config';
import { getLang, getTheme } from '@/lib/i18n/server';
import { PreferencesProvider } from '@/components/providers/PreferencesProvider';
import { UserNotificationsProvider } from '@/components/providers/UserNotificationsProvider';
import { LoginGateProvider } from '@/components/auth/LoginGate';
import { VerificationGateProvider } from '@/components/auth/VerificationGate';
import DashboardNavbar from '@/components/navbar/DashboardNavbar/DashboardNavbar';
import { Suspense } from 'react';
import BootSplash from '@/components/loading/BootSplash';
import SiteTour from '@/components/onboarding/SiteTour';
import BikiaChatBot from '@/components/chatbot/BikiaChatBot';
import RefreshButton from '@/components/shared/RefreshButton';
import FlairHover from '@/components/shared/FlairHover';
import HomeFooter from '@/components/home/HomeFooter';
import SiteFooter from '@/components/shared/SiteFooter';
import AppToaster from '@/components/shared/AppToaster';
import NotificationToastBridge from '@/components/providers/NotificationToastBridge';

export const metadata = { title: 'Bikia', description: 'Connect. Trade. Build a more sustainable future.' };
export const viewport = { themeColor: '#0e1210', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

const THEME_INIT = `(function(){
try{
var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(light|dark)/);
var t=m?m[1]:(
window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark');
document.documentElement.setAttribute('data-theme',t);}
catch(e){}
})();`;

export default async function RootLayout({ children }) {
  const [lang, theme] = await Promise.all([getLang(), getTheme()]);
  return (
    <html lang={lang} dir={DIRS[lang]} data-theme={theme ?? undefined} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
      </head>
      <body>
        <BootSplash />
        <PreferencesProvider initialLang={lang} initialTheme={theme}>
          <UserNotificationsProvider>
          <Suspense fallback={null}>
            <NotificationToastBridge />
          </Suspense>
          <AppToaster />
          <LoginGateProvider authenticated={false}>
            <VerificationGateProvider>
            <DashboardNavbar authenticated={false} />
            <div className="page-host">{children}</div>
            <SiteFooter>
              <HomeFooter />
            </SiteFooter>
            <SiteTour />
            <BikiaChatBot />
            <Suspense fallback={null}>
              <RefreshButton />
            </Suspense>
            <FlairHover />
            </VerificationGateProvider>
          </LoginGateProvider>
          </UserNotificationsProvider>
        </PreferencesProvider>
      </body>
    </html>
  );
}
