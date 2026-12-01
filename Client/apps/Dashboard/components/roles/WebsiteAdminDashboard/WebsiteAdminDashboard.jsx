import { DashboardSection, EmptySection } from '../../shared/Header/Header';
import { sectionEmptyMessage } from '../../../config/dashboardConfig';

export default function WebsiteAdminDashboard({ title, roleLabel, activeSection, t }) {
  return (
    <DashboardSection title={title} subtitle={roleLabel}>
      <EmptySection title={title} message={sectionEmptyMessage(activeSection, t)} t={t} />
    </DashboardSection>
  );
}
