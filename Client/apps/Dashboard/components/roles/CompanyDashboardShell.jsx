import { DashboardSection, EmptySection, SettingsSection } from '../shared/Header/Header';
import StatCard from '../shared/StatCard';
import DataTable from '../shared/DataTable';
import Icon from '../shared/sections/icons';
import OverviewSection from '../shared/sections/OverviewSection/OverviewSection';
import FavoritesGrid from '../shared/sections/Favourites/Favourites';
import ProfileSection from '../shared/sections/Profile/Profile';
import DeliveryPickup from '../shared/sections/Delivery/DeliveryPickup';
import ChatMessaging from '../shared/sections/Messages/ChatMessaging';
import PermissionsSection from '../shared/sections/Permissions/Permissions';
import BuyerDashboard from './BuyerDashboard/BuyerDashboard';
import SellerDashboard from './SellerDashboard/SellerDashboard';
import { sectionEmptyMessage, sectionHasItemActions } from '../../config/dashboardConfig';

function RoleSections({
  activeSection,
  title,
  roleLabel,
  t,
  language,
  data,
  loading,
  error,
  handleApprove,
  handleDecline,
  handlePay,
  handleCancel,
}) {
  const showSeller = ['orders', 'listings', 'auctions'].includes(activeSection);
  const showBuyer = ['orders', 'wallet'].includes(activeSection);
  const isOrders = activeSection === 'orders';

  return (
    <>
      {showSeller && (
        <SellerDashboard
          title={isOrders ? `${title} · ${t('dash.role.seller')}` : title}
          roleLabel={roleLabel}
          activeSection={activeSection}
          t={t}
          language={language}
          data={data}
          loading={loading}
          error={error}
          handleApprove={handleApprove}
          handleDecline={handleDecline}
        />
      )}
      {showBuyer && (
        <BuyerDashboard
          title={isOrders ? `${title} · ${t('dash.role.buyer')}` : title}
          roleLabel={roleLabel}
          activeSection={activeSection}
          t={t}
          language={language}
          data={data}
          loading={loading}
          error={error}
          handlePay={handlePay}
          handleCancel={handleCancel}
        />
      )}
    </>
  );
}

function SectionView({
  section,
  title,
  t,
  role,
  language,
  theme,
  data,
  profile,
  settings,
  onSaveProfile,
  onChangePassword,
  onPhotoChange,
  onThemeChange,
  onLanguageChange,
  onSaveSettings,
}) {
  const stats = data?.stats ?? [];

  if (section === 'overview') {
    return (
      <>
        <div className="company-dashboard-stats">
          {stats.map((item) => (
            <StatCard
              key={item.key}
              label={item.label}
              value={item.value}
              icon={<Icon name={item.icon ?? 'receipt'} />}
              tone={item.tone}
            />
          ))}
        </div>
        <OverviewSection t={t} role={role} />
      </>
    );
  }

  if (section === 'favourites') return <FavoritesGrid />;

  if (section === 'profile') {
    return (
      <ProfileSection
        t={t}
        profile={profile}
        role={role}
        onSave={onSaveProfile}
        onChangePassword={onChangePassword}
        onPhotoChange={onPhotoChange}
      />
    );
  }

  if (section === 'settings') {
    return (
      <SettingsSection
        t={t}
        theme={theme}
        language={language}
        role={role}
        settings={settings}
        canEditBusiness={['COMPANY_OWNER', 'OWNER_COMPANY', 'COMPANY_ADMIN', 'ADMIN_COMPANY'].includes(role)}
        onThemeChange={onThemeChange}
        onLanguageChange={onLanguageChange}
        onSave={onSaveSettings}
      />
    );
  }

  if (section === 'delivery') return <DeliveryPickup lang={language} />;

  if (section === 'messages') return <ChatMessaging lang={language} />;

  if (section === 'sales') {
    return <DataTable rows={data?.sales ?? []} emptyText={sectionEmptyMessage(section, t)} />;
  }

  return (
    <EmptySection
      title={title}
      message={sectionEmptyMessage(section, t)}
      t={t}
      actions={sectionHasItemActions(section)}
    />
  );
}

export default function CompanyDashboardShell({
  variant,
  showAdmins = false,
  title,
  roleLabel,
  activeSection,
  t,
  role,
  language,
  theme,
  data,
  loading = false,
  error = '',
  onSaveProfile,
  onChangePassword,
  onPhotoChange,
  onThemeChange,
  onLanguageChange,
  onSaveSettings,
  handleApprove,
  handleDecline,
  handlePay,
  handleCancel,
  onUpdateMember,
  onRemoveMember,
  onInviteMember,
}) {
  const profile = data?.user?.profile ?? data?.seller?.profile ?? data?.profile ?? data?.user ?? {};
  const settings = data?.settings ?? {};
  const dashboardClass = `company-dashboard--${variant}`;

  if (['orders', 'listings', 'auctions', 'wallet'].includes(activeSection)) {
    return (
      <div className={dashboardClass}>
        <RoleSections
          activeSection={activeSection}
          title={title}
          roleLabel={roleLabel}
          t={t}
          language={language}
          data={data}
          loading={loading}
          error={error}
          handleApprove={handleApprove}
          handleDecline={handleDecline}
          handlePay={handlePay}
          handleCancel={handleCancel}
        />
      </div>
    );
  }

  if (activeSection === 'permissions') {
    return (
      <div className={dashboardClass}>
        <DashboardSection title={title} subtitle={roleLabel}>
          <PermissionsSection
            t={t}
            data={data}
            showAdmins={showAdmins}
            onUpdateMember={onUpdateMember}
            onRemoveMember={onRemoveMember}
            onInviteMember={onInviteMember}
          />
        </DashboardSection>
      </div>
    );
  }

  return (
    <div className={dashboardClass}>
      <DashboardSection title={title} subtitle={roleLabel}>
        <SectionView
          section={activeSection}
          title={title}
          t={t}
          role={role}
          language={language}
          theme={theme}
          data={data}
          profile={profile}
          settings={settings}
          onSaveProfile={onSaveProfile}
          onChangePassword={onChangePassword}
          onPhotoChange={onPhotoChange}
          onThemeChange={onThemeChange}
          onLanguageChange={onLanguageChange}
          onSaveSettings={onSaveSettings}
        />
      </DashboardSection>
    </div>
  );
}
