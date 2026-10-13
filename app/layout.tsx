import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'Bikia', description: 'Connect. Trade. Build a more sustainable future.' };
export const viewport: Viewport = { themeColor: '#0e1210', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
