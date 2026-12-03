import { DashboardSection, EmptySection } from '../../shared/Header/Header';
import { sectionEmptyMessage } from '../../../config/dashboardConfig';

export default function WebsiteAdminDashboard({ title, activeSection, t }) {
  return (
    <DashboardSection title={title}>
      <EmptySection title={title} message={sectionEmptyMessage(activeSection, t)} t={t} />
    </DashboardSection>
  );
}
