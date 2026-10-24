import Link from 'next/link';
import BikiaLogo from '@/components/brand/BikiaLogo';

/** Frame for the account pages: same photo backdrop, card and brand lockup as the sign-in screen. */
export default function AuthShell({ children }) {
  return (
    <main lang="en" dir="ltr" className="auth-page">
      <div className="photo-bg" aria-hidden />
      <div className="vignette" aria-hidden />
      <div className="auth-card">
        <Link href="/" className="auth-brand" aria-label="Bikia home"><BikiaLogo tagline="Circular Economy Marketplace" /></Link>
        {children}
      </div>
    </main>
  );
}
