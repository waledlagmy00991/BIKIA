'use client';

import Navbar from '../Navbar';

export default function DashboardNavbar({ authenticated, userName, role }) {
    return <Navbar authenticated={authenticated} userName={userName} role={role} />;
}
