import './dashboard.css';
import '../../../Dashboard/layouts/DashboardLayout.css';

export default function DashboardLayout({ children }) {
  return <div className="dashboardSurface">{children}</div>;
}
