import { useState } from "react";
import { visibleDashboardGroups } from "../../../config/sidebarConfig";
import SidebarItem from "./SidebarItem";
import "./Sidebar.css";

const ICON_PATHS = {
  overview: "M3 3h8v8H3z M13 3h8v5h-8z M13 10h8v11h-8z M3 13h8v8H3z",
  favourites:
    "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8z",
  addresses: "M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Z M12 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5",
  listings: "M4 4h16v16H4z M8 8h8 M8 12h8 M8 16h5",
  auctions: "m3 21 6-6 M14 3l7 7 M5 9l4-4 10 10-4 4z M12 5l4 4",
  sales: "M3 5h18l-2 14H5L3 5z M3 5 2 2 M8 9h8 M8 13h5",
  messages:
    "M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z",
  delivery:
    "M3 6h11v10H3z M14 10h4l3 3v3h-7 M5.2 17.5a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 1 0-3.6 0 M15.2 17.5a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 1 0-3.6 0",
  notifications: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4",
  permissions: "M12 3 4 6v6c0 4.6 3.4 8 8 9 4.6-1 8-4.4 8-9V6l-8-3z M9 12l2 2 4-4",
  wallet: "M3 5h18v15H3z M3 8h18 M16 14h2 M6 5V3h13v2",
  profile: "M20 21a8 8 0 0 0-16 0 M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10z",
  settings:
    "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M19 13.5l2 1.5-2 3.5-2.4-1a8 8 0 0 1-2 1.2L14 21h-4l-.6-2.3a8 8 0 0 1-2-1.2L5 18.5 3 15l2-1.5a8 8 0 0 1 0-2L3 10l2-3.5 2.4 1a8 8 0 0 1 2-1.2L10 4h4l.6 2.3a8 8 0 0 1 2 1.2l2.4-1L21 10l-2 1.5a8 8 0 0 1 0 2z",
  tickets:
    "M4 14v3a2 2 0 0 0 2 2h1v-5H6a2 2 0 0 0-2 0 M20 14v3a2 2 0 0 1-2 2h-1v-5h1a2 2 0 0 1 2 0 M4 14a8 8 0 0 1 16 0 M12 6a3 3 0 0 0-3 3",
  logout: "M10 17l5-5-5-5 M15 12H3 M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7",
  left: "m15 18-6-6 6-6",
  right: "m9 18 6-6-6-6",
  menu: "M4 6h16 M4 12h16 M4 18h16",
  close: "m18 6-12 12 M6 6l12 12",
  recycle:
    "m7 7 3-4 3 4 M10 3v5 M17 13h4l-2 5 M21 13l-4 3 M7 17l-2 4-3-5 M5 21v-5 M10 8 7 13 M14 8l3 5 M8 17h7",
  users:
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75",
  companies:
    "M3 21h18 M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16 M9 7h2 M13 7h2 M9 11h2 M13 11h2 M9 15h2 M13 15h2 M10 21v-3h4v3",
  requests:
    "M9 11l3 3 8-8 M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9",
  verification:
    "M12 3 4 6v6c0 4.6 3.4 8 8 9 4.6-1 8-4.4 8-9V6l-8-3z M9 12l2 2 4-4",
  interests:
    "M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z M7.5 7.5h.01",
};

function SidebarIcon({ name, size = 20 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}

const ICONS = {
  overview: "overview",
  favourites: "favourites",
  addresses: "addresses",
  listings: "listings",
  auctions: "auctions",
  sales: "sales",
  orders: "sales",
  delivery: "delivery",
  messages: "messages",
  notifications: "notifications",
  permissions: "permissions",
  tickets: "tickets",
  interests: "interests",
  users: "users",
  companies: "companies",
  requests: "requests",
  verification: "verification",
  wallet: "wallet",
  profile: "profile",
  settings: "settings",
};

export default function Sidebar({
  role,
  activeSection,
  onNavigate,
  onLogout,
  t,
  language = "en",
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const groups = visibleDashboardGroups(role);
  const isRTL = language === "ar";
  const translate = t ?? ((key) => key);

  const handleNavigate = (sectionId) => {
    onNavigate?.(sectionId);
    setMobileOpen(false);
  };

  return (
    <>
      <button
        type="button"
        className="sidebar-mobile-toggle"
        onClick={() => setMobileOpen(!mobileOpen)}
        aria-label={
          mobileOpen
            ? translate("dash.sidebar.close")
            : translate("dash.sidebar.open")
        }
        aria-expanded={mobileOpen}
      >
        <SidebarIcon name={mobileOpen ? "close" : "menu"} />
      </button>

      {mobileOpen && (
        <button
          type="button"
          className="sidebar-overlay"
          onClick={() => setMobileOpen(false)}
          aria-label={translate("dash.sidebar.close")}
        />
      )}

      <aside
        dir={isRTL ? "rtl" : "ltr"}
        className={[
          "dashboard-sidebar",
          collapsed ? "collapsed" : "",
          mobileOpen ? "mobile-open" : "",
          isRTL ? "rtl" : "ltr",
        ].join(" ")}
      >
        <div className="sidebar-brand">
          <div className="sidebar-logo">
            {!collapsed && <span>My Dashboard</span>}
          </div>

          <button
            type="button"
            className="sidebar-collapse"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={
              collapsed
                ? translate("dash.sidebar.expand")
                : translate("dash.sidebar.collapse")
            }
            aria-expanded={!collapsed}
          >
            {isRTL ? (
              <SidebarIcon name={collapsed ? "left" : "right"} />
            ) : (
              <SidebarIcon name={collapsed ? "right" : "left"} />
            )}
          </button>
        </div>

        <nav className="sidebar-navigation">
          {groups.map((group) => (
            <div className="sidebar-group" key={group.id}>
              {!collapsed && (
                <p className="sidebar-group-title">
                  {translate(group.labelKey)}
                </p>
              )}

              {group.sections.map((section) => {
                const iconName = ICONS[section.icon] ?? "overview";

                return (
                  <SidebarItem
                    key={section.id}
                    section={section}
                    Icon={() => <SidebarIcon name={iconName} />}
                    label={translate(section.labelKey)}
                    active={activeSection === section.id}
                    collapsed={collapsed}
                    onClick={() => handleNavigate(section.id)}
                  />
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="sidebar-item sidebar-logout"
            onClick={onLogout}
            title={collapsed ? translate("bd.nav.logout") : undefined}
            aria-label={translate("bd.nav.logout")}
          >
            <SidebarIcon name="logout" size={19} />
            {!collapsed && <span>{translate("bd.nav.logout")}</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
