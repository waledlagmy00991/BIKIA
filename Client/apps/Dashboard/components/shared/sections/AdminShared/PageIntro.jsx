export default function PageIntro({ title, subtitle, badge, extra, actions }) {
  return (
    <header className="ux-intro">
      <div>
        {(title || badge || extra) && (
          <div className="ux-titleRow">
            {title && <h2 className="ux-title">{title}</h2>}
            {badge && <span className="ux-badge">{badge}</span>}
            {extra && <span className="ux-badge ux-badgeSoft">{extra}</span>}
          </div>
        )}
        {subtitle && <p className="ux-sub">{subtitle}</p>}
      </div>
      {actions && <div className="ux-introActions">{actions}</div>}
    </header>
  );
}
