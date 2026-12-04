import './Header.css';

function DashboardTitle({ title }) {
  const words = String(title ?? '').trim().split(/\s+/);
  const lastWord = words.pop() ?? '';
  const firstWords = words.join(' ');

  return (
    <h1>
      {firstWords && <span className="dashboard-title-start">{firstWords}</span>}
      {firstWords && ' '}
      <span className={firstWords ? 'dashboard-title-end' : undefined}>{lastWord}</span>
    </h1>
  );
}

export default function Header({ title, subtitle }) {
  return (
    <header className="dashboard-page-header">
      <div>
        {subtitle && <p className="dashboard-page-subtitle">{subtitle}</p>}
        <DashboardTitle title={title} />
      </div>
    </header>
  );
}

export function DashboardSection({ title, subtitle, children }) {
  return (
    <>
      <Header title={title} subtitle={subtitle} />
      {children}
    </>
  );
}

export function EmptySection({ title, message, t, actions = false }) {
  return (
    <section className="seller-panel seller-empty-section">
      <h2>{title}</h2>
      <p>{message}</p>
      {actions && (
        <div className="seller-actions" aria-label={t('dash.seller.actions')}>
          <button type="button" disabled>{t('dash.seller.view')}</button>
          <button type="button" disabled>{t('dash.seller.edit')}</button>
          <button type="button" disabled>{t('dash.seller.delete')}</button>
        </div>
      )}
    </section>
  );
}

export function SettingsSection({ t, theme, language, onThemeChange, onLanguageChange }) {
  return (
    <div className="seller-settings-panel">
      <div className="seller-settings-grid">
        <label className="seller-settings-field">
          <span>{t('dash.settings.language')}</span>
          <select value={language ?? 'en'} onChange={(event) => onLanguageChange?.(event.target.value)}>
            <option value="ar">{t('common.arabic')}</option>
            <option value="en">{t('common.english')}</option>
          </select>
        </label>
        <label className="seller-settings-field">
          <span>{t('dash.settings.appearance')}</span>
          <select value={theme ?? 'light'} onChange={(event) => onThemeChange?.(event.target.value, event)}>
            <option value="light">{t('dash.settings.lightMode')}</option>
            <option value="dark">{t('dash.settings.darkMode')}</option>
          </select>
        </label>
      </div>
    </div>
  );
}
