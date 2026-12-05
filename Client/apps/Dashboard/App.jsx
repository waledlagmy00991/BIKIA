'use client';

import { useEffect, useState } from 'react';
import { translate } from '@bikia/i18n/dictionaries';
import DashboardLayout from './layouts/DashboardLayout';
import { findDashboardSection } from './config/sidebarConfig';
import BuyerDashboard from './components/roles/BuyerDashboard/BuyerDashboard';
import BuyerSellerDashboard from './components/roles/BuyerSellerDashboard/BuyerSellerDashboard';
import CompanyAdminDashboard from './components/roles/CompanyAdminDashboard/CompanyAdminDashboard';
import CompanyOwnerDashboard from './components/roles/CompanyOwnerDashboard/CompanyOwnerDashboard';
import DriverDashboard from './components/roles/DriverDashboard/DriverDashboard';
import SellerDashboard from './components/roles/SellerDashboard/SellerDashboard';
import WebsiteAdminDashboard from './components/roles/WebsiteAdminDashboard/WebsiteAdminDashboard';
import SupportDashboard from './components/roles/SupportDashboard/SupportDashboard';
import SupportInbox from './components/roles/SupportDashboard/SupportInbox';
import { DashboardSection, EmptySection, SettingsSection } from './components/shared/Header/Header';
import OverviewSection from './components/shared/sections/OverviewSection/OverviewSection';
import ProfileSection from './components/shared/sections/Profile/Profile';
import { runThemeTransition } from '../web/lib/theme/transition';
import { SellerOrdersPage } from './components/shared/sections/Orders';
import OrdersEmptyState from './components/shared/sections/Orders/components/EmptyState';
import DeliveryPickup from './components/shared/sections/Delivery/DeliveryPickup';
import ChatMessaging from './components/shared/sections/Messages/ChatMessaging';
import FavoritesGrid from './components/shared/sections/Favourites/Favourites';
import AdminAddresses from './components/shared/sections/AdminAddresses/AdminAddresses';
import AdminNotifications from './components/shared/sections/AdminNotifications/AdminNotifications';

const ROLE_DASHBOARDS = {
  SELLER: { Component: SellerDashboard, labelKey: 'dash.role.seller' },
  BUYER: { Component: BuyerDashboard, labelKey: 'dash.role.buyer' },
  SELLER_BUYER: { Component: BuyerSellerDashboard, labelKey: 'dash.role.sellerBuyer' },
  OWNER_COMPANY: { Component: CompanyOwnerDashboard, labelKey: 'dash.role.companyOwner' },
  COMPANY_OWNER: { Component: CompanyOwnerDashboard, labelKey: 'dash.role.companyOwner' },
  ADMIN_COMPANY: { Component: CompanyAdminDashboard, labelKey: 'dash.role.companyAdmin' },
  COMPANY_ADMIN: { Component: CompanyAdminDashboard, labelKey: 'dash.role.companyAdmin' },
  ADMIN_WEBSITE: { Component: WebsiteAdminDashboard, labelKey: 'dash.role.websiteAdmin' },
  PLATFORM_ADMIN: { Component: WebsiteAdminDashboard, labelKey: 'dash.role.websiteAdmin' },
  SUPPORT: { Component: SupportDashboard, labelKey: 'sup.role.support' },
  DRIVER: { Component: DriverDashboard, labelKey: 'dash.role.driver' },
};

const SHARED_SECTIONS = ['overview', 'favourites', 'messages', 'notifications', 'profile', 'settings'];

// Frontend-only pages (mock data + local state) shown for every role in this dashboard.
const ADMIN_PAGES = ['favourites', 'addresses', 'notifications'];

const MIGRATED_SECTIONS = ['orders', 'delivery', 'messages'];

const COMPANY_ROLES = ['OWNER_COMPANY', 'COMPANY_OWNER', 'ADMIN_COMPANY', 'COMPANY_ADMIN'];

const ORDER_ROLES = ['SELLER', 'BUYER', 'SELLER_BUYER', ...COMPANY_ROLES];

const isOrderDashboardRole = (role) => ORDER_ROLES.includes(role);

function MigratedSection({ section, language }) {
  if (section === 'orders') {
    return (
      <SellerOrdersPage lang={language}>
        <OrdersEmptyState
          title={translate(language, 'ord.emptyTitle_orders')}
          description={translate(language, 'ord.emptyDesc_orders')}
        />
      </SellerOrdersPage>
    );
  }
  const titleKey = section === 'delivery' ? 'deliv.title' : 'chat.title';
  const View = section === 'delivery' ? DeliveryPickup : ChatMessaging;
  return (
    <DashboardSection title={translate(language, titleKey)}>
      <View lang={language} />
    </DashboardSection>
  );
}

function section_for_role(id, role) {
  const found = findDashboardSection(id);
  return found && found.roles.includes(role) ? found : null;
}

function normalizeRole(role) {
  const value = String(role ?? '').trim().toUpperCase();

  const aliases = {
    OWNER: 'COMPANY_OWNER',
    OWNER_COMPANY: 'COMPANY_OWNER',
    ADMIN: 'COMPANY_ADMIN',
    ADMIN_COMPANY: 'COMPANY_ADMIN',
    SITE_ADMIN: 'ADMIN_WEBSITE',
    SUPPORT_TEAM: 'SUPPORT',
  };

  return aliases[value] ?? value;
}

function getDashboardRole(role) {
  const roles = (Array.isArray(role) ? role : [role]).map(normalizeRole).filter(Boolean);

  if (roles.includes('SELLER_BUYER')) return 'SELLER_BUYER';
  if (roles.includes('SELLER') && roles.includes('BUYER')) return 'SELLER_BUYER';

  return roles.find((item) => ROLE_DASHBOARDS[item]) ?? 'COMPANY_OWNER';
}

function SharedSection({
  section,
  title,
  t,
  role,
  theme,
  language,
  data,
  onThemeChange,
  onLanguageChange,
  onSaveProfile,
  onChangePassword,
  onPhotoChange,
  onSaveSettings,
}) {
  const profile = data?.user?.profile ?? data?.seller?.profile ?? data?.profile ?? data?.user ?? {};

  if (section === 'overview') return <OverviewSection t={t} role={role} data={data} language={language} />;
  if (section === 'addresses') return <AdminAddresses lang={language} hideTitle />;
  if (section === 'profile') {
    return (
      <ProfileSection
        t={t}
        language={language}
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
        settings={data?.seller?.settings ?? data?.settings ?? {}}
        canEditBusiness={COMPANY_ROLES.includes(role)}
        onThemeChange={onThemeChange}
        onLanguageChange={onLanguageChange}
        onSave={onSaveSettings}
      />
    );
  }

  return <EmptySection title={title} message={t('dash.common.noData')} t={t} />;
}

export default function DashboardApp({
  data = null,
  role,
  lang = 'en',
  language,
  theme = 'dark',
  onLogout,
  onThemeChange,
  onTheme,
  onLanguageChange,
  onLanguage,
  loading = false,
  error = '',
  handleApprove,
  handleDecline,
  handlePay,
  handleCancel,
  onRemoveMember,
  onInviteMember,
  onSaveProfile,
  onChangePassword,
  onPhotoChange,
  onSaveSettings,
}) {
  const sourceRole = role ?? data?.role ?? data?.user?.role ?? data?.user?.roles ?? 'SELLER';
  const sourceLanguage = language ?? lang ?? 'en';
  const [activeSection, setActiveSection] = useState('overview');
  const [activeTheme, setActiveTheme] = useState(theme);
  const [currentLanguage, setCurrentLanguage] = useState(sourceLanguage);
  const dashboardRole = getDashboardRole(sourceRole);
  const dashboard = ROLE_DASHBOARDS[dashboardRole];
  const Page = dashboard.Component;
  const t = (key) => translate(currentLanguage, key);
  const section = findDashboardSection(activeSection);
  const title = section ? t(section.labelKey) : t('dash.nav.overview');
  const isMigrated = MIGRATED_SECTIONS.includes(activeSection)
    && !(isOrderDashboardRole(dashboardRole) && activeSection === 'orders');
  const isSharedSection = SHARED_SECTIONS.includes(activeSection)
    && !(dashboardRole === 'SUPPORT' && activeSection === 'overview');
  const isAdminPage = ADMIN_PAGES.includes(activeSection);
  const canOpenSection = (id) => Boolean(section_for_role(id, dashboardRole));

  useEffect(() => {
    setActiveTheme(theme);
  }, [theme]);

  useEffect(() => {
    setCurrentLanguage(sourceLanguage);
  }, [sourceLanguage]);

  const changeTheme = (nextTheme, event) => {
    const next = nextTheme === 'light' ? 'light' : 'dark';
    runThemeTransition(() => {
      document.documentElement.dataset.theme = next;
      setActiveTheme(next);
      onThemeChange?.(next);
      onTheme?.(next, event);
    }, event);
  };

  const changeLanguage = (nextLanguage) => {
    const next = nextLanguage === 'ar' ? 'ar' : 'en';
    setCurrentLanguage(next);
    onLanguageChange?.(next);
    onLanguage?.(next);
  };

  return (
    <DashboardLayout
      role={dashboardRole}
      activeSection={activeSection}
      onNavigate={setActiveSection}
      onLogout={onLogout}
      t={t}
      language={currentLanguage}
      theme={activeTheme}
    >
      {isAdminPage ? (
        activeSection === 'favourites' ? (
          <FavoritesGrid/>
        ) : activeSection === 'addresses' ? (
          <AdminAddresses lang={currentLanguage} />
        ) : (
          <AdminNotifications lang={currentLanguage} onNavigate={setActiveSection} canOpen={canOpenSection} />
        )
      ) : isMigrated ? (
        dashboardRole === 'SUPPORT' && activeSection === 'messages' ? (
          <DashboardSection title={title}>
            <SupportInbox t={t} language={currentLanguage} />
          </DashboardSection>
        ) : (
          <MigratedSection section={activeSection} language={currentLanguage} />
        )
      ) : isSharedSection ? (
        <DashboardSection title={title}>
          <SharedSection
            section={activeSection}
            title={title}
            t={t}
            role={dashboardRole}
            theme={activeTheme}
            language={currentLanguage}
            data={data}
            onThemeChange={changeTheme}
            onLanguageChange={changeLanguage}
            onSaveProfile={onSaveProfile}
            onChangePassword={onChangePassword}
            onPhotoChange={onPhotoChange}
            onSaveSettings={onSaveSettings}
          />
        </DashboardSection>
      ) : (
        <Page
          title={title}
          activeSection={activeSection}
          t={t}
          role={dashboardRole}
          language={currentLanguage}
          data={data}
          loading={loading}
          error={error}
          handleApprove={handleApprove}
          handleDecline={handleDecline}
          handlePay={handlePay}
          handleCancel={handleCancel}
          onRemoveMember={onRemoveMember}
          onInviteMember={onInviteMember}
          onSaveProfile={onSaveProfile}
          onChangePassword={onChangePassword}
          onPhotoChange={onPhotoChange}
          onSaveSettings={onSaveSettings}
          onNavigate={setActiveSection}
        />
      )}
    </DashboardLayout>
  );
}
