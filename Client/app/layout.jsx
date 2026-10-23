
import './globals.css';

export const metadata = { title: 'Bikia', description: 'Connect. Trade. Build a more sustainable future.' };
export const viewport = { themeColor: '#0e1210', width: 'device-width', initialScale: 1, viewportFit: 'cover' }; // cover: lets the layouts honour notch/home-bar safe areas

export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
