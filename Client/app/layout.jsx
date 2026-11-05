import './globals.css';
import { DIRS, THEME_COOKIE } from '@/lib/i18n/config';
import { getLang, getTheme } from '@/lib/i18n/server';
import { getSession } from '@/lib/auth/server/guard';
import { PreferencesProvider } from '@/components/providers/PreferencesProvider';
import Navbar from '@/components/navbar/Navbar';
import BootSplash from '@/components/ui/BootSplash';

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

async function isSignedIn() {
  try { return Boolean(await getSession()); } catch { return false; }
}

export default async function RootLayout({ children }) {
  const [lang, theme, signedIn] = await Promise.all([getLang(), getTheme(), isSignedIn()]);
  return (
    <html lang={lang} dir={DIRS[lang]} data-theme={theme ?? undefined} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
      </head>
      <body>
        <BootSplash />
        <PreferencesProvider initialLang={lang} initialTheme={theme}>
          <Navbar authenticated={signedIn} />
          {children}
        </PreferencesProvider>
      </body>
    </html>
  );
}
