'use client';

import { usePathname } from 'next/navigation';

export default function SiteFooter({ children }) {
  const pathname = usePathname();
  const isDashboard = pathname === '/dashboard' || pathname.startsWith('/dashboard/');

  return isDashboard ? null : children;
}
