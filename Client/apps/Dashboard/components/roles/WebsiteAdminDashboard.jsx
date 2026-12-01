import Header, { EmptySection } from '../shared/Header';
import { sectionEmptyMessage } from '../../config/dashboardConfig';

export default function WebsiteAdminDashboard({ title, roleLabel, activeSection, t }) {
  return (
    <>
      <Header title={title} subtitle={roleLabel} />
      <EmptySection title={title} message={sectionEmptyMessage(activeSection, t)} t={t} />
    </>
  );
}
