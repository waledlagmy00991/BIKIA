'use client';

import { usePathname } from 'next/navigation';

const AUTH_ROUTES = ['/login', '/register', '/forgot-password', '/reset-password', '/verify-email'];

export default function SiteFooter({ children }) {
  const pathname = usePathname();
  const isDashboard = pathname === '/dashboard' || pathname.startsWith('/dashboard/');
  const isAuth = AUTH_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`));

  return isDashboard || isAuth ? null : children;
}
