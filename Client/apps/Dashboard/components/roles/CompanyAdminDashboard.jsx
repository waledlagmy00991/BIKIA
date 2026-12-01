import Header, { EmptySection } from '../shared/Header';
import { sectionEmptyMessage, sectionHasItemActions } from '../../config/dashboardConfig';

export default function CompanyAdminDashboard({ title, roleLabel, activeSection, t }) {
  return (
    <>
      <Header title={title} subtitle={roleLabel} />
      <EmptySection
        title={title}
        message={sectionEmptyMessage(activeSection, t)}
        t={t}
        actions={sectionHasItemActions(activeSection)}
      />
    </>
  );
}
