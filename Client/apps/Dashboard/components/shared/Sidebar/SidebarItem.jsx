export default function SidebarItem({
  Icon,
  label,
  active,
  collapsed,
  onClick,
}) {
  return (
    <button
      type="button"
      className={`sidebar-item ${active ? "active" : ""}`}
      onClick={onClick}
      title={collapsed ? label : undefined}
      aria-label={label}
      aria-current={active ? "page" : undefined}
    >
      <Icon size={19} strokeWidth={1.8} />

      {!collapsed && (
        <>
          <span className="sidebar-item-label">{label}</span>
          {active && (
            <span className="active-indicator" aria-hidden="true">
              ›
            </span>
          )}
        </>
      )}
    </button>
  );
}
