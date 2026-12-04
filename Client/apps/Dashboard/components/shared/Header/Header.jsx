import { useEffect, useRef, useState } from 'react';
import FlairButton from '@bikia/ui/FlairButton';
import { fileToAvatarDataUrl, readProfileUpdate, writeProfileUpdate } from '../../../../web/lib/profile-update';
import { initials } from '../sections/Profile/Profile';
import RoleBadge from '../RoleBadge/RoleBadge';
import './Header.css';

const SETTINGS_SECTIONS = [
  { key: 'account', titleKey: 'dash.settings.section.account' },
  { key: 'business', titleKey: 'dash.settings.section.business' },
  { key: 'security', titleKey: 'dash.settings.section.security' },
  { key: 'shipping', titleKey: 'dash.settings.section.shipping' },
  { key: 'payment', titleKey: 'dash.settings.section.payment' },
  { key: 'appearance', titleKey: 'dash.settings.section.appearance' },
  { key: 'privacy', titleKey: 'dash.settings.section.privacy' },
];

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

function settingsValues(form) {
  const data = new FormData(form);
  const values = Object.fromEntries(data.entries());
  form.querySelectorAll('input[type="checkbox"]').forEach((input) => {
    values[input.name] = input.checked;
  });
  return values;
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

function SettingsField({ label, name, value = '', type = 'text', full = false, placeholder = '' }) {
  return (
    <label className={`seller-settings-field${full ? ' seller-settings-full' : ''}`}>
      <span>{label}</span>
      <input name={name} type={type} defaultValue={value ?? ''} placeholder={placeholder} />
    </label>
  );
}

function SettingsSelect({ label, name, value = '', options, full = false }) {
  return (
    <label className={`seller-settings-field${full ? ' seller-settings-full' : ''}`}>
      <span>{label}</span>
      <select name={name} defaultValue={value ?? ''}>
        {options.map(([optionValue, optionLabel]) => <option key={optionValue} value={optionValue}>{optionLabel}</option>)}
      </select>
    </label>
  );
}

function SettingsTextarea({ label, name, value = '', full = true }) {
  return (
    <label className={`seller-settings-field${full ? ' seller-settings-full' : ''}`}>
      <span>{label}</span>
      <textarea name={name} rows={4} defaultValue={value ?? ''} />
    </label>
  );
}

function SettingsToggle({ label, name, checked = false, hint = '' }) {
  return (
    <label className="seller-settings-toggle">
      <span>
        <strong>{label}</strong>
        {hint && <small>{hint}</small>}
      </span>
      <input name={name} type="checkbox" defaultChecked={Boolean(checked)} />
    </label>
  );
}

function formatMemberDate(value, language) {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG' : 'en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
}

function SettingsPanel({ activeSection, values, t, theme, language, role, canEditBusiness, avatarSrc, onChoosePhoto }) {
  if (activeSection === 'account') {
    return (
      <>
        <div className="seller-settings-profileHead">
          <div className="seller-settings-avatar">
            {avatarSrc ? <img src={avatarSrc} alt="" /> : <span>{initials(values.fullName ?? values.name)}</span>}
          </div>
          <div className="seller-settings-identity">
            <strong>{values.fullName ?? values.name ?? '—'}</strong>
          </div>
          <div className="seller-settings-roleGroup">
            <RoleBadge t={t} role={role} fallback={values.role} />
          </div>
        </div>
        <FlairButton type="button" className="seller-flair-button seller-settings-photoButton" onClick={onChoosePhoto}>
          {t('dash.seller.changePhoto')}
        </FlairButton>
        <div className="seller-settings-grid">
          <SettingsField label={t('dash.profile.fullName')} name="fullName" value={values.fullName ?? values.name} />
          <SettingsField label={t('dash.seller.username')} name="username" value={values.username} />
          <SettingsField label={t('dash.profile.email')} name="email" type="email" value={values.email} />
          <SettingsField label={t('dash.profile.phone')} name="phone" type="tel" value={values.phone} />
        </div>
        <dl className="seller-settings-info">
          <div><dt>{t('dash.profile.accountId')}</dt><dd>{values.fullName ?? values.name ?? values.email ?? '—'}</dd></div>
          <div><dt>{t('dash.settings.accountType')}</dt><dd><RoleBadge t={t} role={role} fallback={values.role} /></dd></div>
          <div><dt>{t('dash.settings.memberSince')}</dt><dd>{formatMemberDate(values.createdAt, language)}</dd></div>
          <div><dt>{t('dash.settings.verification')}</dt><dd>{values.verificationStatus || '—'}</dd></div>
        </dl>
      </>
    );
  }

  if (activeSection === 'business' && !canEditBusiness) {
    return (
      <dl className="seller-settings-info">
        <div><dt>{t('dash.profile.company')}</dt><dd>{values.company ?? values.companyName ?? '—'}</dd></div>
        <div><dt>{t('dash.settings.businessType')}</dt><dd>{values.type || '—'}</dd></div>
        <div><dt>{t('dash.settings.businessDescription')}</dt><dd>{values.description || '—'}</dd></div>
        <div><dt>{t('dash.settings.businessAddress')}</dt><dd>{values.address || '—'}</dd></div>
        <div><dt>{t('dash.settings.contactEmail')}</dt><dd>{values.email ?? values.companyEmail ?? '—'}</dd></div>
        <div><dt>{t('dash.settings.contactPhone')}</dt><dd>{values.phone ?? values.companyPhone ?? '—'}</dd></div>
        <div><dt>{t('dash.settings.website')}</dt><dd>{values.website || '—'}</dd></div>
      </dl>
    );
  }

  if (activeSection === 'business') {
    return (
      <div className="seller-settings-grid">
        <SettingsField label={t('dash.profile.company')} name="company" value={values.company ?? values.companyName} />
        <SettingsSelect
          label={t('dash.settings.businessType')}
          name="type"
          value={values.type}
          options={[
            ['individual', t('dash.settings.individualSeller')],
            ['company', t('dash.settings.registeredCompany')],
            ['factory', t('dash.settings.factoryManufacturer')],
            ['wholesaler', t('dash.settings.wholesalerReseller')],
          ]}
        />
        <SettingsTextarea label={t('dash.settings.businessDescription')} name="description" value={values.description} />
        <SettingsField label={t('dash.settings.businessAddress')} name="address" value={values.address} full />
        <SettingsField label={t('dash.settings.contactEmail')} name="email" type="email" value={values.email ?? values.companyEmail} />
        <SettingsField label={t('dash.settings.contactPhone')} name="phone" type="tel" value={values.phone ?? values.companyPhone} />
        <SettingsField label={t('dash.settings.website')} name="website" type="url" value={values.website} full />
      </div>
    );
  }

  if (activeSection === 'security') {
    return (
      <>
        <SettingsToggle label={t('dash.settings.twoFactor')} name="twoFactor" checked={values.twoFactor} />
        <SettingsSelect
          label={t('dash.settings.verificationMethod')}
          name="method"
          value={values.method ?? 'app'}
          options={[
            ['app', t('dash.settings.authenticatorApp')],
            ['sms', t('dash.settings.smsCode')],
          ]}
        />
        <SettingsToggle label={t('dash.settings.loginAlerts')} name="loginAlerts" checked={values.loginAlerts} />
        <SettingsToggle label={t('dash.settings.rememberDevice')} name="remember" checked={values.remember} />
        <SettingsSelect
          label={t('dash.settings.autoSignOut')}
          name="timeout"
          value={values.timeout ?? '60'}
          options={[
            ['15', t('dash.settings.minutes15')],
            ['60', t('dash.settings.oneHour')],
            ['480', t('dash.settings.eightHours')],
          ]}
        />
      </>
    );
  }

  if (activeSection === 'shipping') {
    return (
      <>
        <div className="seller-settings-grid">
          <SettingsField label={t('dash.settings.pickupAddress')} name="address" value={values.address} full />
          <SettingsField label={t('dash.settings.city')} name="city" value={values.city} />
          <SettingsField label={t('dash.settings.shippingContactName')} name="contact" value={values.contact} />
          <SettingsField label={t('dash.settings.shippingContactPhone')} name="phone" type="tel" value={values.phone} />
          <SettingsSelect
            label={t('dash.settings.handlingTime')}
            name="handling"
            value={values.handling ?? '2'}
            options={[
              ['1', t('dash.settings.oneBusinessDay')],
              ['2', t('dash.settings.twoBusinessDays')],
              ['3', t('dash.settings.threeToFiveBusinessDays')],
            ]}
          />
        </div>
        <SettingsToggle label={t('dash.settings.standardDelivery')} name="standard" checked={values.standard} />
        <SettingsToggle label={t('dash.settings.expressDelivery')} name="express" checked={values.express} />
        <SettingsToggle label={t('dash.settings.buyerPickup')} name="pickup" checked={values.pickup} />
        <SettingsTextarea label={t('dash.settings.packagingNotes')} name="packNote" value={values.packNote} />
      </>
    );
  }

  if (activeSection === 'payment') {
    return (
      <>
        <ul className="seller-settings-list">
          <li><strong>{t('dash.settings.onlinePayment')}</strong><span>{values.checkoutDescription || '—'}</span></li>
          <li><strong>{t('dash.settings.bankPayouts')}</strong><span>{values.payoutDescription || '—'}</span></li>
        </ul>
        <SettingsSelect
          label={t('dash.settings.payoutSchedule')}
          name="schedule"
          value={values.schedule ?? 'weekly'}
          options={[
            ['weekly', t('dash.settings.weekly')],
            ['biweekly', t('dash.settings.everyTwoWeeks')],
            ['monthly', t('dash.settings.monthly')],
          ]}
        />
        <SettingsToggle label={t('dash.settings.paymentAlerts')} name="payNotifs" checked={values.payNotifs} />
        <SettingsToggle label={t('dash.settings.paymentReceipts')} name="receipts" checked={values.receipts} />
      </>
    );
  }

  if (activeSection === 'appearance') {
    return (
      <>
        <div className="seller-settings-grid">
          <SettingsSelect
            label={t('dash.settings.language')}
            name="language"
            value={language}
            options={[
              ['ar', t('common.arabic')],
              ['en', t('common.english')],
            ]}
          />
          <SettingsSelect label={t('dash.settings.appearance')} name="theme" value={theme} options={[['light', t('dash.settings.lightMode')], ['dark', t('dash.settings.darkMode')]]} />
          <SettingsSelect
            label={t('dash.settings.density')}
            name="density"
            value={values.density ?? 'comfortable'}
            options={[
              ['comfortable', t('dash.settings.comfortable')],
              ['compact', t('dash.settings.compact')],
            ]}
          />
          <SettingsSelect label={t('dash.settings.itemsPerPage')} name="perPage" value={values.perPage ?? '20'} options={[['10', '10'], ['20', '20'], ['50', '50']]} />
        </div>
      </>
    );
  }

  return (
    <>
      <SettingsSelect
        label={t('dash.settings.profileVisibility')}
        name="visibility"
        value={values.visibility ?? 'public'}
        options={[
          ['public', t('dash.settings.public')],
          ['registered', t('dash.settings.registeredUsersOnly')],
          ['private', t('dash.settings.private')],
        ]}
      />
      <SettingsToggle label={t('dash.settings.showEmail')} name="showEmail" checked={values.showEmail} />
      <SettingsToggle label={t('dash.settings.showPhone')} name="showPhone" checked={values.showPhone} />
      <SettingsToggle label={t('dash.settings.allowMessages')} name="allowMessages" checked={values.allowMessages} />
      <SettingsToggle label={t('dash.settings.anonymousUsage')} name="analytics" checked={values.analytics} />
    </>
  );
}

export function SettingsSection({
  t,
  theme,
  language,
  role,
  settings = {},
  canEditBusiness = false,
  onThemeChange,
  onLanguageChange,
  onSave,
}) {
  const [activeSection, setActiveSection] = useState('account');
  const [savedSettings, setSavedSettings] = useState(settings);
  const [avatarSrc, setAvatarSrc] = useState(settings?.account?.avatar ?? settings?.account?.photo ?? '');
  const [avatarFile, setAvatarFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState({ kind: '', text: '' });
  const formRef = useRef(null);
  const photoInput = useRef(null);
  const active = SETTINGS_SECTIONS.find((section) => section.key === activeSection) ?? SETTINGS_SECTIONS[0];
  const values = savedSettings[activeSection] ?? {};
  const readOnlyBusiness = activeSection === 'business' && !canEditBusiness;
  const canSave = !readOnlyBusiness && !saving;

  useEffect(() => {
    setSavedSettings(settings);
    const stored = readProfileUpdate();
    setAvatarSrc(settings?.account?.avatar || settings?.account?.photo || stored.avatar || '');
  }, [settings]);

  const choosePhoto = () => {
    photoInput.current?.click();
  };

  const changePhoto = async (event) => {
    const input = event.target;
    const file = input.files?.[0];
    if (file) {
      setAvatarFile(file);
      const src = await fileToAvatarDataUrl(file);
      setAvatarSrc(src);
    }
    input.value = '';
  };

  const saveSettings = async (event) => {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const nextValues = settingsValues(form);
    setSaving(true);
    setSaveNotice({ kind: '', text: '' });

    try {
      if (activeSection === 'appearance') {
        if (nextValues.language !== language) onLanguageChange?.(nextValues.language);
        if (nextValues.theme !== theme) onThemeChange?.(nextValues.theme, event);
      }

      let resolvedAvatar = avatarSrc;
      if (onSave) {
        const result = await onSave(activeSection, { ...nextValues, avatarFile });
        if (result?.avatarUrl) resolvedAvatar = result.avatarUrl;
      }

      setSavedSettings((current) => ({
        ...current,
        [activeSection]: { ...current[activeSection], ...nextValues, avatar: resolvedAvatar },
      }));
      setAvatarSrc(resolvedAvatar);
      setAvatarFile(null);

      if (activeSection === 'account') {
        const name = nextValues.fullName ?? nextValues.name;
        writeProfileUpdate({
          ...(name ? { name } : {}),
          ...(nextValues.username ? { username: nextValues.username } : {}),
          ...(resolvedAvatar ? { avatar: resolvedAvatar } : {}),
        }, settings?.account?.id);
        window.dispatchEvent(new Event('bikia-auth-change'));
      }
      setSaveNotice({ kind: 'ok', text: t('prof.saved') });
    } catch (err) {
      setSaveNotice({ kind: 'error', text: err?.message || t('prof.err.save') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="seller-settings-layout">
      <nav className="seller-settings-nav" aria-label={t('dash.settings.title')}>
        {SETTINGS_SECTIONS.map((section) => (
          <button key={section.key} type="button" className="seller-settings-nav-button" data-active={section.key === activeSection || undefined} onClick={() => { setSaveNotice({ kind: '', text: '' }); setActiveSection(section.key); }}>
            {t(section.titleKey)}
          </button>
        ))}
      </nav>
      <form ref={formRef} key={`${activeSection}-${language}-${theme}-${JSON.stringify(values)}`} className="seller-panel seller-settings-panel" onSubmit={saveSettings}>
        <div className="seller-settings-heading">
          <h2>{t(active.titleKey)}</h2>
        </div>
        <input ref={photoInput} type="file" accept="image/*" hidden onChange={changePhoto} />
        <SettingsPanel activeSection={activeSection} values={values} t={t} theme={theme} language={language} role={role} canEditBusiness={canEditBusiness} avatarSrc={avatarSrc} onChoosePhoto={choosePhoto} />
        {saveNotice.text && (
          <p className={`db-notice ${saveNotice.kind === 'error' ? 'db-notice_error' : 'db-notice_ok'}`} role="status">
            {saveNotice.text}
          </p>
        )}
        <div className="seller-settings-actions">
          <FlairButton type="button" className="seller-flair-button seller-flair-soft" onClick={() => formRef.current?.reset()}>
            {t('common.cancel')}
          </FlairButton>
          <FlairButton type="submit" className="seller-flair-button" disabled={!canSave}>
            {saving ? t('prof.saving') : t('dash.seller.save')}
          </FlairButton>
        </div>
      </form>
    </div>
  );
}
