"use client";

import { useEffect, useRef, useState } from "react";
import { get, getBlob, patch, post } from "../../../../web/api/client";
import { submitLogout } from "../../../../web/lib/auth/client";
import "../../../layouts/DashboardLayout.css";
import "../../../layouts/admin-light.css";
import { DashboardSection } from "../../shared/Header/Header";
import StatCard from "../../shared/StatCard";
import ProfileClient from "../../../../web/components/profile/ProfileClient";
import EscrowCountdown from "./EscrowCountdown";
import "./WebsiteAdminDashboard.css";

const LIMIT = 20;

const NAV = [
  ["overview", "Overview", "overview"],
  ["users", "Users Management", "users"],
  ["companies", "Companies Management", "companies"],
  ["listings", "Listings Management", "listings"],
  ["orders", "Orders Management", "sales"],
  ["auctions", "Auctions Management", "auctions"],
  ["requests", "Purchase Requests", "requests"],
  ["verification", "Verification & Approvals", "permissions"],
  ["support", "Support & Complaints", "support"],
  ["notifications", "Notifications", "notifications"],
  ["reports", "Reports & Analytics", "reports"],
  ["finance", "Site Earnings & Escrow", "reports"],
  ["wallet", "Wallet", "wallet"],
  ["profile", "Profile", "profile"],
  ["settings", "Settings", "settings"],
];
const DOCK_ICON = {
  overview: "home",
  users: "users",
  companies: "companies",
  listings: "listings",
  sales: "orders",
  auctions: "auctions",
  requests: "requests",
  permissions: "verification",
  support: "support",
  notifications: "bell",
  reports: "reports",
  wallet: "wallet",
  profile: "profile",
  settings: "settings",
};

const DOCK_PATHS = {
  home: (
    <>
      <path d="m3 10 9-7 9 7" />
      <path d="M5 9v11h14V9M9 20v-7h6v7" />
    </>
  ),
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="10" cy="7" r="4" />
      <path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  companies: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M9 21V9h6v12M7 7h2m6 0h2M7 11h1m8 0h1" />
    </>
  ),
  listings: (
    <>
      <path d="M4 4h16v16H4zM8 8h8M8 12h8M8 16h5" />
    </>
  ),
  orders: (
    <>
      <path d="M4 5h16v14H4zM8 9h8M8 13h5M8 16h3" />
      <path d="m15 15 2 2 4-4" />
    </>
  ),
  auctions: (
    <>
      <path d="m14 4 6 6M4 20l10-10M3 21l5-5M13 5l6 6M16 2l6 6" />
      <path d="m10 9 5 5" />
    </>
  ),
  requests: (
    <>
      <path d="M5 3h14v18H5zM8 8h8M8 12h8M8 16h5" />
    </>
  ),
  verification: (
    <>
      <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  support: (
    <>
      <path d="M4 14v-3a8 8 0 0 1 16 0v3" />
      <path d="M4 14H3a2 2 0 0 0-2 2v2a2 2 0 0 0 2 2h3v-6H4ZM20 14h1a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-3v-6h2Z" />
    </>
  ),
  bell: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
    </>
  ),
  reports: (
    <>
      <path d="M4 19V5M4 19h17" />
      <path d="m7 15 4-4 3 2 6-7" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z" />
    </>
  ),
  wallet: (
    <>
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path d="M3 10h18" />
      <path d="M16 15h2" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" />
    </>
  ),
  logout: (
    <>
      <path d="M10 17l5-5-5-5M15 12H3" />
      <path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" />
    </>
  ),
  menu: (
    <>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </>
  ),
  close: (
    <>
      <path d="m18 6-12 12M6 6l12 12" />
    </>
  ),
};

function DockIcon({ name }) {
  return (
    <svg
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {DOCK_PATHS[name] || DOCK_PATHS.home}
    </svg>
  );
}

function AdminDockNav({ active, onNavigate, onLogout, t: _t }) {
  return (
    <nav className="db-nav" aria-label="Website admin navigation">
      {NAV.map(([id, label, icon]) => {
        const dockIcon = DOCK_ICON[icon] || "home";

        return (
          <button
            key={id}
            type="button"
            className={`db-item ${active === id ? "db-itemActive" : ""}`}
            aria-current={active === id ? "page" : undefined}
            title={label}
            onClick={() => onNavigate(id)}
          >
            <span className="db-icon">
              <DockIcon name={dockIcon} />
            </span>
            <span className="db-label">{label}</span>
          </button>
        );
      })}

      <button
        type="button"
        className="db-item db-itemLogout"
        onClick={onLogout}
        title="Logout"
      >
        <span className="db-icon">
          <DockIcon name="logout" />
        </span>
        <span className="db-label">Logout</span>
      </button>
    </nav>
  );
}

function AdminDockShell({
  active,
  onNavigate,
  onLogout,
  t,
  language,
  theme,
  roleLabel,
  children,
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const closeRef = useRef(null);
  const drawerRef = useRef(null);

  const menuLabel = t ? t("bd.nav.menu") : "Menu";
  const closeLabel = t ? t("bd.nav.close") : "Close";

  useEffect(() => {
    if (!open) return undefined;

    const previousOverflow = document.body.style.overflow;

    const onKey = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        return;
      }

      if (event.key !== "Tab") return;

      const drawer = drawerRef.current;
      const nodes = drawer?.querySelectorAll(
        'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
      );

      if (!nodes?.length) return;

      const first = nodes[0];
      const last = nodes[nodes.length - 1];

      if (!drawer.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      triggerRef.current?.focus();
    };
  }, [open]);

  const navigate = (id) => {
    onNavigate(id);
    setOpen(false);
  };

  return (
    <div
      className="dashboard-layout admin-ui wad-shell"
      dir={language === "ar" ? "rtl" : "ltr"}
      data-theme={theme}
    >
      <aside className="db-rail">
        <div className="db-dock">
          <AdminDockNav
            active={active}
            onNavigate={navigate}
            onLogout={onLogout}
            t={t}
          />
        </div>
      </aside>

      <main className="dashboard-content">
        <button
          ref={triggerRef}
          type="button"
          className="db-mobileBar"
          aria-label={menuLabel}
          aria-expanded={open}
          aria-controls="wad-drawer"
          onClick={() => setOpen(true)}
        >
          <DockIcon name="menu" />
          <span>{menuLabel}</span>
        </button>

        {children}
      </main>

      {open && (
        <button
          type="button"
          className="db-backdrop"
          aria-label={closeLabel}
          onClick={() => setOpen(false)}
        />
      )}

      <div
        ref={drawerRef}
        id="wad-drawer"
        className={`db-drawer ${open ? "db-drawerOpen" : ""}`}
        role="dialog"
        aria-modal={open ? "true" : undefined}
        aria-label={menuLabel}
        inert={!open}
      >
        <div className="db-drawerHead">
          <span>{roleLabel}</span>
          <button
            ref={closeRef}
            type="button"
            className="db-item"
            aria-label={closeLabel}
            onClick={() => setOpen(false)}
            tabIndex={open ? 0 : -1}
          >
            <DockIcon name="close" />
          </button>
        </div>

        <AdminDockNav
          active={active}
          onNavigate={navigate}
          onLogout={onLogout}
          t={t}
        />
      </div>
    </div>
  );
}

const INFO = {
  overview:
    "A live snapshot of the platform and the items that need your attention.",
  users:
    "Search accounts, review their roles and suspend or reactivate access.",
  companies: "Registered companies and where each one stands in verification.",
  listings:
    "Every material listing across the marketplace and its review status.",
  orders:
    "Orders placed on the platform, with buyer, seller and payment status.",
  auctions:
    "Auctions with their pricing, bids and schedule. Active ones can be cancelled.",
  requests: "Buyer purchase requests.",
  verification:
    "Open each company's two submitted documents, then approve or reject the request. Only you can verify a company.",
  support:
    "Disputes opened on orders. Resolve each one by releasing funds or refunding the buyer.",
  notifications: "Alerts sent to your admin account.",
  reports:
    "Platform totals, wallet balances and the audit trail of admin actions.",
  wallet: "Platform wallet balances and recent ledger movements.",
  finance:
    "What the site earned from commissions and transfer fees, separated from the money held until shipping completes.",
  profile: "Your site admin account details.",
  settings: "Platform configuration.",
};

const TONES = {
  good: [
    "ACTIVE",
    "PUBLISHED",
    "VERIFIED",
    "APPROVED",
    "COMPLETED",
    "RESOLVED",
    "READ",
    "SOLD",
  ],
  warn: [
    "PENDING",
    "PENDING_AI_REVIEW",
    "PENDING_MANUAL_REVIEW",
    "SCHEDULED",
    "ESCROW",
    "AWAITING_PAYMENT",
    "AWAITING_WINNER_PAYMENT",
    "OFFERED_TO_SECOND_BIDDER",
    "OPEN",
    "UNREAD",
    "NOT_SUBMITTED",
    "ENDED",
    "PAUSED",
    "DRAFT",
  ],
  bad: [
    "INACTIVE",
    "REJECTED",
    "CANCELLED",
    "DISPUTED",
    "REFUNDED",
    "NO_SALE",
    "ARCHIVED",
  ],
};

const tone = (value) =>
  Object.keys(TONES).find((key) => TONES[key].includes(value)) ?? "neutral";
const pretty = (value) => (value ? String(value).replace(/_/g, " ") : "—");

const errorText = (err) =>
  err?.status === 403
    ? "You do not have permission to access this data (403)."
    : err?.message || "Request failed.";

const date = (value) => (value ? new Date(value).toLocaleString() : "—");
const names = (list) => (list ?? []).map((item) => item.name).join(", ") || "—";
const shortId = (id) => (id ? String(id).slice(0, 8) : "—");

function useApi(path) {
  const [state, setState] = useState({ data: null, loading: true, error: "" });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setState((current) => ({ ...current, loading: true, error: "" }));
    get(path)
      .then(
        (res) =>
          alive &&
          setState({ data: res?.data ?? null, loading: false, error: "" }),
      )
      .catch(
        (err) =>
          alive &&
          setState({ data: null, loading: false, error: errorText(err) }),
      );
    return () => {
      alive = false;
    };
  }, [path, tick]);
  return { ...state, reload: () => setTick((n) => n + 1) };
}

function Loading() {
  return (
    <div className="wad-skeleton" role="status" aria-label="Loading">
      <span />
      <span />
      <span />
      <span />
    </div>
  );
}

function ErrorBox({ message, onRetry }) {
  return (
    <div className="wad-error" role="alert">
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="wad-btn" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

function Status({ loading, error, onRetry, children }) {
  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} onRetry={onRetry} />;
  return children;
}

function Empty({ children }) {
  return <p className="wad-empty">{children}</p>;
}

function Unavailable({ title, message }) {
  return (
    <section className="seller-panel wad-panel wad-unavailable">
      <span className="wad-badge wad-tone-neutral">Not available</span>
      <h2>{title}</h2>
      <p className="wad-muted">{message}</p>
    </section>
  );
}

function ListSection({
  title,
  path,
  fixed = {},
  filters = [],
  columns,
  actions,
  emptyText = "No records found.",
}) {
  const [page, setPage] = useState(1);
  const [values, setValues] = useState({});
  const [draft, setDraft] = useState({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const params = new URLSearchParams({
    page: String(page),
    limit: String(LIMIT),
  });
  Object.entries({ ...fixed, ...values }).forEach(
    ([key, value]) => value && params.set(key, value),
  );
  const { data, loading, error, reload } = useApi(`${path}?${params}`);
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / LIMIT));

  useEffect(() => {
    if (data && page > pages) setPage(pages);
  }, [data, page, pages]);

  const apply = (event) => {
    event.preventDefault();
    setValues(draft);
    setPage(1);
  };

  const run = async (action) => {
    setMessage("");
    setBusy(true);
    try {
      await action.run();
      reload();
    } catch (err) {
      setMessage(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="seller-panel wad-panel">
      <div className="wad-panelHead">
        <h2>{title}</h2>
        {!loading && !error && (
          <span className="wad-note">
            {total} {total === 1 ? "record" : "records"}
          </span>
        )}
      </div>

      {filters.length > 0 && (
        <form className="wad-toolbar" onSubmit={apply}>
          {filters.map((filter) =>
            filter.options ? (
              <select
                key={filter.name}
                aria-label={filter.label}
                value={draft[filter.name] ?? ""}
                onChange={(e) =>
                  setDraft({ ...draft, [filter.name]: e.target.value })
                }
              >
                <option value="">{filter.label}: all</option>
                {filter.options.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            ) : (
              <input
                key={filter.name}
                type="search"
                placeholder={filter.label}
                aria-label={filter.label}
                value={draft[filter.name] ?? ""}
                onChange={(e) =>
                  setDraft({ ...draft, [filter.name]: e.target.value })
                }
              />
            ),
          )}
          <button type="submit" className="wad-btn wad-btn-primary">
            Apply
          </button>
          {(Object.values(values).some(Boolean) ||
            Object.values(draft).some(Boolean)) && (
            <button
              type="button"
              className="wad-btn"
              onClick={() => {
                setDraft({});
                setValues({});
                setPage(1);
              }}
            >
              Clear
            </button>
          )}
        </form>
      )}

      {message && <ErrorBox message={message} />}

      <Status loading={loading} error={error} onRetry={reload}>
        {items.length === 0 ? (
          <Empty>{emptyText}</Empty>
        ) : (
          <div className="wad-tableWrap">
            <table className="wad-table">
              <thead>
                <tr>
                  {columns.map(([key, label]) => (
                    <th key={key}>{label}</th>
                  ))}
                  {actions && <th className="wad-thActions">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {items.map((row) => (
                  <tr key={row.id}>
                    {columns.map(([key, , render]) => {
                      const value = render ? render(row) : row[key];
                      return (
                        <td
                          key={key}
                          className={key === "id" ? "wad-cellId" : undefined}
                        >
                          {key === "status" ? (
                            <span
                              className={`wad-badge wad-tone-${tone(value)}`}
                            >
                              {pretty(value)}
                            </span>
                          ) : (
                            (value ?? "—")
                          )}
                        </td>
                      );
                    })}
                    {actions && (
                      <td>
                        <div className="wad-actions">
                          {actions(row).map((action) => (
                            <button
                              key={action.label}
                              type="button"
                              className={`wad-btn wad-btn-${actionTone(action.label)}`}
                              disabled={busy}
                              onClick={() => run(action)}
                            >
                              {action.label}
                            </button>
                          ))}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {total > LIMIT && (
          <div className="wad-pager">
            <button
              type="button"
              className="wad-btn"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </button>
            <span>
              Page {page} of {pages}
            </span>
            <button
              type="button"
              className="wad-btn"
              disabled={page >= pages}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        )}
      </Status>
    </section>
  );
}

const COMPANY_DETAIL_TITLES = {
  users: "Users",
  listings: "Listings",
  auctions: "Auctions",
};

function countLink(count, onClick) {
  if (!count) return <span>0</span>;
  return (
    <button type="button" className="wad-link" onClick={onClick}>
      {count}
    </button>
  );
}

function CompanyDetailModal({ detail, onClose }) {
  const { data, loading, error } = useApi(`/admin/companies/${detail.id}`);
  const users = data?.users ?? [];
  const listings = data?.listings ?? [];
  const auctions = listings.filter((item) => item.auction);

  return (
    <div className="wad-modalOverlay" onClick={onClose} role="presentation">
      <div
        className="wad-modal seller-panel"
        role="dialog"
        aria-modal="true"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="wad-panelHead">
          <h2>
            {detail.name} — {COMPANY_DETAIL_TITLES[detail.kind]}
          </h2>
          <button type="button" className="wad-btn" onClick={onClose}>
            Close
          </button>
        </div>
        <Status loading={loading} error={error}>
          {detail.kind === "users" && (
            <div className="wad-tableWrap">
              <table className="wad-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Status</th>
                    <th>Roles</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user.id}>
                      <td>{user.name}</td>
                      <td>{user.email}</td>
                      <td>
                        <span className={`wad-badge wad-tone-${tone(user.status)}`}>
                          {pretty(user.status)}
                        </span>
                      </td>
                      <td>{names(user.roles)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {detail.kind === "listings" && (
            <div className="wad-tableWrap">
              <table className="wad-table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Status</th>
                    <th>Method</th>
                    <th>Price</th>
                    <th>Quantity</th>
                  </tr>
                </thead>
                <tbody>
                  {listings.map((listing) => (
                    <tr key={listing.id}>
                      <td>{listing.title}</td>
                      <td>
                        <span className={`wad-badge wad-tone-${tone(listing.status)}`}>
                          {pretty(listing.status)}
                        </span>
                      </td>
                      <td>{pretty(listing.salesMethod)}</td>
                      <td>{listing.price}</td>
                      <td>{`${listing.availableQuantity} ${listing.unit}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {detail.kind === "auctions" && (
            <div className="wad-tableWrap">
              <table className="wad-table">
                <thead>
                  <tr>
                    <th>Listing</th>
                    <th>Auction status</th>
                    <th>Ends at</th>
                  </tr>
                </thead>
                <tbody>
                  {auctions.map((listing) => (
                    <tr key={listing.auction.id}>
                      <td>{listing.title}</td>
                      <td>
                        <span className={`wad-badge wad-tone-${tone(listing.auction.status)}`}>
                          {pretty(listing.auction.status)}
                        </span>
                      </td>
                      <td>{date(listing.auction.endsAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Status>
      </div>
    </div>
  );
}

function CompaniesSection() {
  const [detail, setDetail] = useState(null);
  const open = (row, kind) =>
    setDetail({ id: row.id, name: row.name, kind });

  return (
    <>
      <ListSection
        title="Companies"
        path="/admin/companies"
        filters={[
          { name: "q", label: "Search company" },
          {
            name: "verificationStatus",
            label: "Verification",
            options: ["NOT_SUBMITTED", "PENDING", "VERIFIED", "REJECTED"],
          },
        ]}
        columns={[
          ["name", "Company"],
          ["email", "Email"],
          [
            "location",
            "Location",
            (r) => [r.city, r.country].filter(Boolean).join(", ") || "—",
          ],
          ["status", "Verification", (r) => r.verificationStatus],
          [
            "users",
            "Users",
            (r) => countLink(r._count?.users, () => open(r, "users")),
          ],
          [
            "listings",
            "Listings",
            (r) => countLink(r._count?.listings, () => open(r, "listings")),
          ],
          [
            "auctions",
            "Auctions",
            (r) => countLink(r.auctionCount, () => open(r, "auctions")),
          ],
        ]}
      />
      {detail && (
        <CompanyDetailModal detail={detail} onClose={() => setDetail(null)} />
      )}
    </>
  );
}

const actionTone = (label) =>
  ["Suspend", "Reject", "Cancel", "Remove", "Refund buyer"].includes(label)
    ? "danger"
    : "primary";

function askReason(label) {
  const reason = window.prompt(label);
  if (!reason || !reason.trim())
    throw new Error("Action cancelled: a reason is required.");
  return reason.trim();
}

function Overview({ onNavigate }) {
  const dash = useApi("/admin/dashboard");
  const listings = useApi("/admin/listings?limit=1");
  const orders = useApi("/admin/orders?limit=1");
  const totals = dash.data?.totals;
  const stat = (title, value, tone) => (
    <StatCard
      title={title}
      value={value ?? "—"}
      tone={tone}
      available={value != null}
    />
  );
  return (
    <>
      <div className="wad-stats">
        {stat("Total users", totals?.users, "green")}
        {stat("Total companies", totals?.companies, "teal")}
        {stat("Total listings", listings.data?.total, "gold")}
        {stat("Total orders", orders.data?.total, "indigo")}
      </div>
      {(listings.error || orders.error) && (
        <ErrorBox message={listings.error || orders.error} />
      )}
      <div className="wad-split">
        <section className="seller-panel wad-panel">
          <div className="wad-panelHead">
            <h2>Needs attention</h2>
          </div>
          <Status
            loading={dash.loading}
            error={dash.error}
            onRetry={dash.reload}
          >
            <ul className="wad-attention">
              {[
                [
                  "Companies awaiting verification",
                  totals?.pendingVerification,
                  "verification",
                ],
                [
                  "Listings pending review",
                  totals?.pendingListings,
                  "listings",
                ],
                ["Open disputes", totals?.openDisputes, "support"],
                [
                  "Orders in escrow, unpaid or disputed",
                  totals?.escrowOrders,
                  "orders",
                ],
              ].map(([label, value, target]) => (
                <li key={label}>
                  <button type="button" onClick={() => onNavigate(target)}>
                    <span>{label}</span>
                    <strong className={value > 0 ? "wad-hot" : undefined}>
                      {value ?? "—"}
                    </strong>
                  </button>
                </li>
              ))}
            </ul>
          </Status>
        </section>
        <section className="seller-panel wad-panel">
          <div className="wad-panelHead">
            <h2>Recent platform activity</h2>
          </div>
          <Status
            loading={dash.loading}
            error={dash.error}
            onRetry={dash.reload}
          >
            {(dash.data?.recentActivity ?? []).length === 0 ? (
              <Empty>No recent activity.</Empty>
            ) : (
              <ul className="wad-feed">
                {dash.data.recentActivity.slice(0, 10).map((entry) => (
                  <li key={entry.id}>
                    <div>
                      <strong>{pretty(entry.action)}</strong>
                      <span className="wad-muted">
                        {entry.resourceType}
                        {entry.actor?.name ? ` · ${entry.actor.name}` : ""}
                      </span>
                    </div>
                    <time className="wad-muted">{date(entry.createdAt)}</time>
                  </li>
                ))}
              </ul>
            )}
          </Status>
        </section>
      </div>
    </>
  );
}

function Reports() {
  const dash = useApi("/admin/dashboard");
  const totals = dash.data?.totals;
  const stat = (title, value, tone) => (
    <StatCard
      title={title}
      value={value ?? "—"}
      tone={tone}
      available={value != null}
    />
  );
  return (
    <>
      <Status loading={dash.loading} error={dash.error} onRetry={dash.reload}>
        <h3 className="wad-groupTitle">Accounts and marketplace</h3>
        <div className="wad-stats">
          {stat("Active users", totals?.activeUsers, "green")}
          {stat("Pending verification", totals?.pendingVerification, "gold")}
          {stat("Pending listings", totals?.pendingListings, "amber")}
          {stat("Active auctions", totals?.activeAuctions, "violet")}
          {stat(
            "Orders in escrow / unpaid / disputed",
            totals?.escrowOrders,
            "indigo",
          )}
          {stat("Open disputes", totals?.openDisputes, "red")}
        </div>
        <h3 className="wad-groupTitle">Wallets</h3>
        <div className="wad-stats">
          {stat(
            "Wallet balance available",
            dash.data?.walletBalances?.available,
            "teal",
          )}
          {stat(
            "Wallet balance in escrow",
            dash.data?.walletBalances?.escrowLocked,
            "cyan",
          )}
          {stat("Total BAME purchased", dash.data?.totalSpxPurchased, "blue")}
        </div>
      </Status>
      <ListSection
        title="Audit log"
        path="/admin/audit-logs"
        filters={[
          { name: "action", label: "Action" },
          { name: "resourceType", label: "Resource type" },
        ]}
        columns={[
          ["action", "Action"],
          ["resourceType", "Resource"],
          ["reason", "Reason"],
          ["createdAt", "Date", (r) => date(r.createdAt)],
        ]}
        emptyText="No audit log entries."
      />
    </>
  );
}

function PlatformWallet() {
  const wallet = useApi("/coin-purchases/wallet");
  const data = wallet.data;
  const transactions = data?.recentTransactions ?? [];

  return (
    <Status loading={wallet.loading} error={wallet.error} onRetry={wallet.reload}>
      <div className="wad-stats">
        <StatCard
          title="Available balance"
          value={data?.availableBalance ?? "0"}
          tone="green"
          available
        />
        <StatCard
          title="Reserved (escrow / deposits)"
          value={data?.reservedBalance ?? "0"}
          tone="gold"
          available
        />
        <StatCard
          title="Currency"
          value={data?.currency ?? "BAME"}
          tone="teal"
          available
        />
      </div>
      <section className="seller-panel wad-panel">
        <div className="wad-panelHead">
          <h2>Recent transactions</h2>
        </div>
        {transactions.length === 0 ? (
          <Empty>No transactions yet.</Empty>
        ) : (
          <ul className="wad-feed">
            {transactions.map((tx) => (
              <li key={tx.id}>
                <div>
                  <strong>{pretty(tx.type)}</strong>
                  <span className="wad-muted">{tx.description ?? ""}</span>
                </div>
                <span className="wad-muted">
                  {tx.amount} {data?.currency ?? "BAME"}
                </span>
                <time className="wad-muted">{date(tx.createdAt)}</time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Status>
  );
}

function SiteFinance() {
  const finance = useApi("/admin/finance");
  const data = finance.data;
  const earnings = data?.earnings;
  const escrow = data?.escrow;
  const fees = data?.recentFees ?? [];
  const stat = (title, value, tone) => (
    <StatCard title={title} value={value ?? "—"} tone={tone} available={value != null} />
  );

  return (
    <Status loading={finance.loading} error={finance.error} onRetry={finance.reload}>
      <h3 className="wad-groupTitle">Site earnings</h3>
      <div className="wad-stats">
        {stat("Order commission (10%)", earnings?.orderCommission, "green")}
        {stat("Transfer fees (1%)", earnings?.transferFees, "teal")}
        {stat("Total site earnings", earnings?.total, "blue")}
        {stat("Commissioned orders", earnings?.orderCommissionCount, "violet")}
        {stat("Charged transfers", earnings?.transferFeesCount, "indigo")}
      </div>
      <h3 className="wad-groupTitle">Money held until shipping completes</h3>
      <div className="wad-stats">
        {stat("Locked escrow balance", escrow?.lockedBalance, "gold")}
        {stat("Orders holding escrow", escrow?.ordersCount, "amber")}
        {stat("Escrow amount in orders", escrow?.ordersAmount, "cyan")}
      </div>
      <section className="seller-panel wad-panel">
        <div className="wad-panelHead">
          <h2>Recent site fees</h2>
        </div>
        {fees.length === 0 ? (
          <Empty>No site fees collected yet.</Empty>
        ) : (
          <ul className="wad-feed">
            {fees.map((fee) => (
              <li key={fee.id}>
                <div>
                  <strong>{pretty(fee.type)}</strong>
                  <span className="wad-muted">
                    {fee.order?.listing?.title ?? fee.description ?? ""}
                  </span>
                </div>
                <span className="wad-muted">{fee.amount} BAME</span>
                <time className="wad-muted">{date(fee.createdAt)}</time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Status>
  );
}

const REQUIRED_DOCUMENTS = [
  ["COMMERCIAL_REGISTRATION", "Commercial registration"],
  ["TAX_REGISTRATION", "Tax registration"],
];

const VERIFICATION_TABS = [
  ["PENDING", "Pending"],
  ["VERIFIED", "Approved"],
  ["REJECTED", "Rejected"],
];


function DocumentCard({ label, doc, companyId }) {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState("");
  const [docError, setDocError] = useState("");

  const docPath = `/admin/companies/${companyId}/documents/${doc?.id}`;

  useEffect(() => {
    return () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
    };
  }, [preview?.url]);

  if (!doc) {
    return (
      <div className="wad-docCard">
        <h3>{label}</h3>
        <p className="wad-muted">This document was not submitted.</p>
      </div>
    );
  }

  const fetchDocument = async (disposition) => {
    const { blob } = await getBlob(`${docPath}?disposition=${disposition}`);
    return blob;
  };

  const togglePreview = async () => {
    if (open) {
      setOpen(false);
      return;
    }
    setBusy("preview");
    setDocError("");
    try {
      const blob = await fetchDocument("inline");
      setPreview({
        url: URL.createObjectURL(blob),
        pdf: blob.type === "application/pdf",
      });
      setOpen(true);
    } catch {
      setDocError("Unable to load this document.");
    } finally {
      setBusy("");
    }
  };

  const openInNewTab = async () => {
    setBusy("open");
    setDocError("");
    try {
      const blob = await fetchDocument("inline");
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      setDocError("Unable to open this document.");
    } finally {
      setBusy("");
    }
  };

  const download = async () => {
    setBusy("download");
    setDocError("");
    try {
      const blob = await fetchDocument("attachment");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = doc.documentType
        ? `${doc.documentType.toLowerCase()}`
        : "document";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      setDocError("Unable to download this document.");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="wad-docCard">
      <div className="wad-docHead">
        <h3>{label}</h3>
        <span className={`wad-badge wad-tone-${tone(doc.status)}`}>
          {pretty(doc.status)}
        </span>
      </div>
      <p className="wad-muted">
        Submitted {date(doc.createdAt)}
        {doc.reviewedAt ? ` · Reviewed ${date(doc.reviewedAt)}` : ""}
      </p>
      {doc.reviewNotes && (
        <p className="wad-docNote">Reason: {doc.reviewNotes}</p>
      )}
      {docError && <p className="wad-docNote">{docError}</p>}
      <div className="wad-docActions">
        <button
          type="button"
          className="wad-btn wad-btn-primary"
          aria-expanded={open}
          disabled={Boolean(busy)}
          onClick={togglePreview}
        >
          {busy === "preview" ? "Loading…" : open ? "Hide preview" : "Preview"}
        </button>
        <button
          type="button"
          className="wad-btn"
          disabled={Boolean(busy)}
          onClick={openInNewTab}
        >
          {busy === "open" ? "Opening…" : "Open in new tab"}
        </button>
        <button
          type="button"
          className="wad-btn"
          disabled={Boolean(busy)}
          onClick={download}
        >
          {busy === "download" ? "Downloading…" : "Download"}
        </button>
      </div>
      {open && preview && (
        preview.pdf ? (
          <iframe
            className="wad-docFrame"
            src={preview.url}
            title={`${label} preview`}
          />
        ) : (
          <img
            className="wad-docImage"
            src={preview.url}
            alt={`${label} preview`}
          />
        )
      )}
    </div>
  );
}

function VerificationDetail({ companyId, onBack }) {
  const {
    data: company,
    loading,
    error,
    reload,
  } = useApi(`/admin/companies/${companyId}`);
  const [mode, setMode] = useState(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const documents = company?.documents ?? [];
  const documentOf = (type) =>
    documents.find((item) => item.documentType === type);
  const pending = company?.verificationStatus === "PENDING";
  const complete = REQUIRED_DOCUMENTS.every(([type]) => documentOf(type));
  const owners = (company?.users ?? [])
    .filter((user) => user.roles?.some((role) => role.name === "OWNER"))
    .map((user) => `${user.name} (${user.email})`)
    .join(", ");

  const decide = async (decision) => {
    if (busy) return;
    const trimmed = reason.trim();
    if (decision === "REJECT" && !trimmed) {
      setMessage("A rejection reason is required.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      await patch(`/admin/companies/${companyId}/verification`, {
        decision,
        ...(decision === "REJECT" && { reason: trimmed }),
      });
      setMode(null);
      setReason("");
      reload();
    } catch (err) {
      setMessage(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const chooseMode = (next) => {
    setMode(next);
    setMessage("");
  };

  return (
    <section className="seller-panel wad-panel">
      <div className="wad-panelHead">
        <h2>{company?.name ?? "Company verification"}</h2>
        <button type="button" className="wad-btn" onClick={onBack}>
          Back to requests
        </button>
      </div>

      <Status loading={loading} error={error} onRetry={reload}>
        {company && (
          <>
            <dl className="wad-facts">
              <div>
                <dt>Verification</dt>
                <dd>
                  <span
                    className={`wad-badge wad-tone-${tone(company.verificationStatus)}`}
                  >
                    {pretty(company.verificationStatus)}
                  </span>
                </dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{company.email ?? "—"}</dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd>{company.phone ?? "—"}</dd>
              </div>
              <div>
                <dt>Location</dt>
                <dd>
                  {[company.city, company.country].filter(Boolean).join(", ") ||
                    "—"}
                </dd>
              </div>
              <div>
                <dt>Owner</dt>
                <dd>{owners || "—"}</dd>
              </div>
            </dl>

            <div className="wad-docGrid">
              {REQUIRED_DOCUMENTS.map(([type, label]) => (
                <DocumentCard key={type} label={label} doc={documentOf(type)} companyId={companyId} />
              ))}
            </div>

            {message && <ErrorBox message={message} />}

            {!pending && (
              <p className="wad-muted">
                {company.verificationStatus === "NOT_SUBMITTED"
                  ? "This company has not submitted documents."
                  : "This request has already been reviewed."}
              </p>
            )}

            {pending && !complete && (
              <p className="wad-muted">
                Both documents must be submitted before this request can be
                approved.
              </p>
            )}

            {pending && mode === null && (
              <div className="wad-decision">
                <button
                  type="button"
                  className="wad-btn wad-btn-primary"
                  disabled={busy || !complete}
                  onClick={() => chooseMode("approve")}
                >
                  Approve
                </button>
                <button
                  type="button"
                  className="wad-btn wad-btn-danger"
                  disabled={busy}
                  onClick={() => chooseMode("reject")}
                >
                  Reject
                </button>
              </div>
            )}

            {pending && mode === "approve" && (
              <div className="wad-decision wad-decisionBox">
                <p>
                  Approve this company? Its owner will receive the verified
                  badge.
                </p>
                <div className="wad-decision">
                  <button
                    type="button"
                    className="wad-btn wad-btn-primary"
                    disabled={busy}
                    onClick={() => decide("APPROVE")}
                  >
                    {busy ? "Approving…" : "Confirm approval"}
                  </button>
                  <button
                    type="button"
                    className="wad-btn"
                    disabled={busy}
                    onClick={() => chooseMode(null)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {pending && mode === "reject" && (
              <div className="wad-decision wad-decisionBox">
                <label className="wad-reasonField">
                  <span>Reason for rejection (shown to the company owner)</span>
                  <textarea
                    value={reason}
                    maxLength={1000}
                    rows={4}
                    disabled={busy}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
                <div className="wad-decision">
                  <button
                    type="button"
                    className="wad-btn wad-btn-danger"
                    disabled={busy || !reason.trim()}
                    onClick={() => decide("REJECT")}
                  >
                    {busy ? "Rejecting…" : "Confirm rejection"}
                  </button>
                  <button
                    type="button"
                    className="wad-btn"
                    disabled={busy}
                    onClick={() => chooseMode(null)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </Status>
    </section>
  );
}

function VerificationReview() {
  const [tab, setTab] = useState("PENDING");
  const [selected, setSelected] = useState(null);
  const [version, setVersion] = useState(0);

  if (selected) {
    return (
      <VerificationDetail
        companyId={selected}
        onBack={() => {
          setSelected(null);
          setVersion((n) => n + 1);
        }}
      />
    );
  }

  return (
    <>
      <div className="wad-tabs" role="tablist" aria-label="Verification status">
        {VERIFICATION_TABS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            className={`wad-btn${tab === value ? " wad-btn-primary" : ""}`}
            onClick={() => setTab(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <ListSection
        key={`${tab}-${version}`}
        title="Verification requests"
        path="/admin/companies"
        fixed={{ verificationStatus: tab }}
        columns={[
          ["name", "Company"],
          ["email", "Email"],
          ["documents", "Documents submitted", (r) => r._count?.documents],
          ["createdAt", "Created", (r) => date(r.createdAt)],
          ["status", "Status", (r) => r.verificationStatus],
        ]}
        actions={(row) => [
          {
            label: tab === "PENDING" ? "Review" : "View",
            run: async () => setSelected(row.id),
          },
        ]}
        emptyText={`No ${tab === "PENDING" ? "pending" : tab === "VERIFIED" ? "approved" : "rejected"} verification requests.`}
      />
    </>
  );
}

const USER_STATUS = ["PENDING", "ACTIVE", "INACTIVE"];

const setUserStatus = (row, status) => ({
  label: status === "INACTIVE" ? "Suspend" : "Activate",
  run: () => patch(`/admin/users/${row.id}/status`, { status }),
});

const isRemovableListing = (status) => !["SOLD", "ARCHIVED"].includes(status);

const CANCELABLE_AUCTION_STATUSES = [
  "SCHEDULED",
  "ACTIVE",
  "AWAITING_WINNER_PAYMENT",
  "OFFERED_TO_SECOND_BIDDER",
];

function buildAdminContent({ onNavigate } = {}) {
  return {
    overview: <Overview onNavigate={onNavigate ?? (() => {})} />,
    users: (
      <ListSection
        title="Users"
        path="/admin/users"
        filters={[
          { name: "q", label: "Search name, email or phone" },
          { name: "status", label: "Status", options: USER_STATUS },
          {
            name: "role",
            label: "Role",
            options: [
              "BUYER",
              "SELLER",
              "ADMIN",
              "OWNER",
              "SUPPORT_TEAM",
              "SITE_ADMIN",
            ],
          },
        ]}
        columns={[
          ["name", "Name"],
          ["email", "Email"],
          ["role", "Role", (r) => names(r.roles)],
          ["status", "Status"],
        ]}
        actions={(row) => [
          ...(row.status === "ACTIVE" ? [setUserStatus(row, "INACTIVE")] : []),
          ...(row.status === "INACTIVE" ? [setUserStatus(row, "ACTIVE")] : []),
        ]}
      />
    ),
    companies: <CompaniesSection />,
    listings: (
      <ListSection
        title="Listings"
        path="/admin/listings"
        filters={[
          { name: "q", label: "Search title" },
          {
            name: "status",
            label: "Status",
            options: [
              "DRAFT",
              "PENDING_AI_REVIEW",
              "PENDING_MANUAL_REVIEW",
              "PUBLISHED",
              "REJECTED",
              "PAUSED",
              "SOLD",
              "ARCHIVED",
            ],
          },
          {
            name: "salesMethod",
            label: "Sales method",
            options: ["FIXED_PRICE", "AUCTION"],
          },
        ]}
        columns={[
          ["title", "Material"],
          ["company", "Company", (r) => r.company?.name],
          ["quantity", "Quantity", (r) => `${r.availableQuantity} ${r.unit}`],
          ["price", "Price"],
          ["status", "Status"],
        ]}
        actions={(row) =>
          isRemovableListing(row.status)
            ? [
                {
                  label: "Remove",
                  run: () =>
                    post(`/admin/listings/${row.id}/remove`, {
                      reason: askReason("Reason for removing this listing:"),
                    }),
                },
              ]
            : []
        }
      />
    ),
    orders: (
      <ListSection
        title="Orders"
        path="/admin/orders"
        filters={[
          {
            name: "status",
            label: "Status",
            options: [
              "AWAITING_PAYMENT",
              "ESCROW",
              "DISPUTED",
              "COMPLETED",
              "REFUNDED",
              "CANCELLED",
            ],
          },
        ]}
        columns={[
          ["id", "Order ID", (r) => shortId(r.id)],
          ["listing", "Listing", (r) => r.listing?.title],
          ["buyer", "Buyer", (r) => r.buyerCompany?.name],
          ["seller", "Seller", (r) => r.sellerCompany?.name],
          ["amount", "Total"],
          ["escrowRelease", "Auto-release", (r) => <EscrowCountdown order={r} />],
          ["status", "Status"],
        ]}
      />
    ),
    auctions: (
      <ListSection
        title="Auctions"
        path="/admin/auctions"
        filters={[
          {
            name: "status",
            label: "Status",
            options: [
              "SCHEDULED",
              "ACTIVE",
              "ENDED",
              "AWAITING_WINNER_PAYMENT",
              "OFFERED_TO_SECOND_BIDDER",
              "SOLD",
              "NO_SALE",
              "CANCELLED",
            ],
          },
        ]}
        columns={[
          ["title", "Title", (r) => r.listing?.title],
          ["startingPrice", "Starting price"],
          ["bid", "Winning bid", (r) => r.winnerBid?.amount],
          ["bids", "Bids", (r) => r._count?.bids],
          ["endsAt", "End date", (r) => date(r.endsAt)],
          ["status", "Status"],
        ]}
        actions={(row) =>
          CANCELABLE_AUCTION_STATUSES.includes(row.status)
            ? [
                {
                  label: "Cancel",
                  run: () =>
                    post(`/admin/auctions/${row.id}/cancel`, {
                      reason: askReason("Reason for cancelling this auction:"),
                    }),
                },
              ]
            : []
        }
      />
    ),
    requests: (
      <ListSection
        title="Purchase Requests"
        path="/admin/purchase-requests"
        filters={[
          { name: "q", label: "Search listing, buyer or email" },
          {
            name: "status",
            label: "Status",
            options: [
              "PENDING",
              "APPROVED",
              "PAID",
              "REJECTED",
              "CANCELLED",
              "EXPIRED",
              "PRICE_CHANGE_PENDING",
            ],
          },
        ]}
        columns={[
          ["id", "Request ID", (r) => shortId(r.id)],
          ["listing", "Listing", (r) => r.listing?.title],
          ["buyer", "Buyer", (r) => r.buyerCompany?.name ?? r.buyerUser?.name],
          ["quantity", "Quantity", (r) => `${r.requestedQuantity} ${r.listing?.unit ?? ""}`],
          ["price", "Unit price", (r) => r.agreedUnitPrice ?? r.listingPriceAtRequest],
          ["order", "Order", (r) => shortId(r.order?.id)],
          ["status", "Status"],
          ["createdAt", "Created", (r) => date(r.createdAt)],
        ]}
        emptyText="No purchase requests found."
      />
    ),
    verification: <VerificationReview />,
    support: (
      <ListSection
        title="Order disputes"
        path="/admin/disputes"
        filters={[
          { name: "status", label: "Status", options: ["OPEN", "RESOLVED"] },
        ]}
        columns={[
          ["reason", "Subject"],
          ["user", "User", (r) => r.openedBy?.name ?? r.openedBy?.email],
          ["order", "Listing", (r) => r.order?.listing?.title],
          ["createdAt", "Date", (r) => date(r.createdAt)],
          ["status", "Status"],
        ]}
        actions={(row) =>
          row.status === "OPEN"
            ? [
                {
                  label: "Release to seller",
                  run: () =>
                    post(`/admin/disputes/${row.id}/resolve`, {
                      resolution: "SELLER_RELEASE",
                      reason: askReason(
                        "Reason for releasing funds to the seller:",
                      ),
                    }),
                },
                {
                  label: "Refund buyer",
                  run: () =>
                    post(`/admin/disputes/${row.id}/resolve`, {
                      resolution: "BUYER_REFUND",
                      reason: askReason("Reason for refunding the buyer:"),
                    }),
                },
              ]
            : []
        }
        emptyText="No disputes found."
      />
    ),
    notifications: (
      <ListSection
        title="Notifications"
        path="/admin/notifications"
        filters={[
          { name: "unreadOnly", label: "Unread only", options: ["true"] },
        ]}
        columns={[
          ["type", "Title"],
          ["message", "Message"],
          ["createdAt", "Date", (r) => date(r.createdAt)],
          ["status", "Status", (r) => (r.readAt ? "READ" : "UNREAD")],
        ]}
        actions={(row) =>
          row.readAt
            ? []
            : [
                {
                  label: "Mark as read",
                  run: () => patch(`/admin/notifications/${row.id}/read`, {}),
                },
              ]
        }
        emptyText="No notifications."
      />
    ),
    reports: <Reports />,
    finance: <SiteFinance />,
    wallet: <PlatformWallet />,
    profile: <ProfileClient />,
    settings: (
      <Unavailable
        title="Settings"
        message="This feature is not available yet. The admin API has no platform settings endpoint."
      />
    ),
  };
}

export function ManagementPanel({ section }) {
  return buildAdminContent({})[section] ?? null;
}

export default function WebsiteAdminDashboard({
  theme = "dark",
  language = "en",
  roleLabel = "Website admin dashboard",
  t,
}) {
  const [active, setActive] = useState("overview");
  const title = NAV.find(([id]) => id === active)?.[1] ?? "Overview";
  const content = buildAdminContent({ onNavigate: setActive });

  return (
    <AdminDockShell
      active={active}
      onNavigate={setActive}
      onLogout={submitLogout}
      t={t}
      language={language}
      theme={theme}
      roleLabel={roleLabel}
    >
      <DashboardSection title={title} subtitle={roleLabel}>
        <p className="wad-intro">{INFO[active]}</p>
        {content[active]}
      </DashboardSection>
    </AdminDockShell>
  );
}
