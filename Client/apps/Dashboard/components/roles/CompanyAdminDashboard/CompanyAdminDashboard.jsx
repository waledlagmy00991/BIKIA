import CompanyDashboardShell from '../CompanyDashboardShell';
import './CompanyAdminDashboard.css';

export default function CompanyAdminDashboard(props) {
  return <CompanyDashboardShell {...props} variant="admin" showAdmins={false} />;
}
