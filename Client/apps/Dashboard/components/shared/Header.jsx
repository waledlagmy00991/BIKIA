import { useEffect, useRef, useState } from 'react';
import SellerSettings from '../../../web/components/dashboard/seller/settings/SellerSettings';

const EMPTY_PROFILE = { username: '', name: '', email: '', phone: '' };

export default function Header({ title, subtitle }) {
  return (
    <header className="dashboard-page-header">
      <div>
        {subtitle && <p className="dashboard-page-subtitle">{subtitle}</p>}
        <h1>{title}</h1>
      </div>
    </header>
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

export function ProfileSection({ t }) {
  const [editing, setEditing] = useState(false);
  const [passwordEditing, setPasswordEditing] = useState(false);
  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [photo, setPhoto] = useState('');
  const photoInput = useRef(null);

  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo);
  }, [photo]);

  const updateField = (event) => {
    const { name, value } = event.target;
    setProfile((current) => ({ ...current, [name]: value }));
  };

  const changePhoto = (event) => {
    const file = event.target.files?.[0];
    if (file) setPhoto(URL.createObjectURL(file));
  };

  const fields = [
    ['username', 'dash.seller.username'],
    ['name', 'dash.profile.fullName'],
    ['email', 'dash.profile.email'],
    ['phone', 'dash.profile.phone'],
  ];

  return (
    <section className="seller-panel seller-profile">
      <div className="seller-profile-photo">
        {photo ? <img src={photo} alt={t('dash.seller.profilePhoto')} /> : <span>BI</span>}
        <input ref={photoInput} type="file" accept="image/*" hidden onChange={changePhoto} />
        <button type="button" onClick={() => photoInput.current?.click()}>{t('dash.seller.changePhoto')}</button>
      </div>
      <div className="seller-profile-fields">
        {fields.map(([name, labelKey]) => (
          <label className="seller-field" key={name}>
            <span>{t(labelKey)}</span>
            <input name={name} type={name === 'email' ? 'email' : 'text'} value={profile[name]} disabled={!editing} onChange={updateField} />
          </label>
        ))}
        {passwordEditing && (
          <label className="seller-field">
            <span>{t('dash.seller.changePassword')}</span>
            <input type="password" autoComplete="new-password" />
          </label>
        )}
      </div>
      <div className="seller-profile-actions">
        <button type="button" className="seller-secondary-button" onClick={() => setPasswordEditing(!passwordEditing)}>
          {t('dash.seller.changePassword')}
        </button>
        <button type="button" className="seller-secondary-button" onClick={() => setEditing(true)} disabled={editing}>
          {t('dash.seller.edit')}
        </button>
        <button type="button" className="seller-primary-button" onClick={() => setEditing(false)} disabled={!editing}>
          {t('dash.seller.save')}
        </button>
      </div>
    </section>
  );
}

function Toggle({ label, checked, onChange }) {
  return (
    <label className="seller-setting-toggle">
      <span>{label}</span>
      <input type="checkbox" checked={checked} onChange={onChange} />
    </label>
  );
}

export function SettingsSection({ t, theme, language, onThemeChange, onLanguageChange }) {
  const [preferences, setPreferences] = useState({ email: false, marketing: false });
  const [interests, setInterests] = useState('');
  const toggle = (key) => (event) => {
    setPreferences((current) => ({ ...current, [key]: event.target.checked }));
  };

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <SellerSettings onThemeChange={onThemeChange} onLanguageChange={onLanguageChange} />
    <div className="seller-settings">
      <section className="seller-panel">
        <h2>{t('dash.seller.accountPreferences')}</h2>
        <Toggle label={t('dash.seller.emailNotifications')} checked={preferences.email} onChange={toggle('email')} />
        <Toggle label={t('dash.seller.marketingEmails')} checked={preferences.marketing} onChange={toggle('marketing')} />
        <label className="seller-field">
          <span>{t('dash.seller.interests')}</span>
          <input type="text" value={interests} placeholder={t('dash.seller.interestsPlaceholder')} onChange={(event) => setInterests(event.target.value)} />
        </label>
      </section>
      <section className="seller-panel">
        <h2>{t('dash.seller.systemPreferences')}</h2>
        <label className="seller-field">
          <span>{t('dash.settings.appearance')}</span>
          <select value={theme} onChange={(event) => onThemeChange(event.target.value, event)}>
            <option value="dark">{t('dash.settings.darkMode')}</option>
            <option value="light">{t('dash.settings.lightMode')}</option>
          </select>
        </label>
        <label className="seller-field">
          <span>{t('dash.settings.language')}</span>
          <select value={language} onChange={(event) => onLanguageChange(event.target.value)}>
            <option value="en">English</option>
            <option value="ar">العربية</option>
          </select>
        </label>
      </section>
    </div>
    </div>
  );
}
