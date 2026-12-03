import CompanyDashboardShell from '../CompanyDashboardShell';
import './CompanyOwnerDashboard.css';

export default function CompanyOwnerDashboard(props) {
  return <CompanyDashboardShell {...props} variant="owner" showAdmins />;
}
