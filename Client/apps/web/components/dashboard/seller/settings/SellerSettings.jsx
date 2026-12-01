'use client';

import { useEffect, useRef, useState } from 'react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { ConfirmDialog, Toast } from '../Feedback';
import { useSellerT } from '../useSellerT';
import { INITIAL_SETTINGS, VALIDATORS, validatePassword } from './mock-settings';
import { SETTINGS_STRINGS } from './settings-strings';
import styles from './SellerSettings.module.css';

const SECTIONS = ['account', 'business', 'security', 'notifications', 'shipping', 'payment', 'appearance', 'privacy'];
const NOTIFY_EVENTS = ['newOrder', 'request', 'auction', 'payment', 'shipping', 'messages'];

function Field({ label, error, hint, children, full }) {
  return (
    <label className={`${styles.field} ${full ? styles.full : ''}`}>
      <span className={styles.label}>{label}</span>
      {children}
      {hint && !error && <small className={styles.hint}>{hint}</small>}
      {error && <small className={styles.error} role="alert">{error}</small>}
    </label>
  );
}

function Toggle({ checked, onChange, label, hint }) {
  return (
    <div className={styles.toggleRow}>
      <div>
        <strong>{label}</strong>
        {hint && <small>{hint}</small>}
      </div>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`${styles.switch} ${checked ? styles.switchOn : ''}`} onClick={() => onChange(!checked)}>
        <i />
      </button>
    </div>
  );
}

function ImagePicker({ label, value, onPick, onClear, s, round, initials }) {
  const ref = useRef(null);
  return (
    <div className={styles.picker}>
      <div className={`${styles.preview} ${round ? styles.round : ''}`}>
        {value ? <img src={value} alt="" /> : <span>{initials}</span>}
      </div>
      <div className={styles.pickerBody}>
        <span className={styles.label}>{label}</span>
        <div className={styles.row}>
          <button type="button" className={styles.ghost} onClick={() => ref.current?.click()}>{s('upload')}</button>
          {value && <button type="button" className={styles.ghost} onClick={onClear}>{s('remove')}</button>}
        </div>
        <small className={styles.hint}>{s('imgHint')}</small>
        <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { onPick(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
    </div>
  );
}

export default function SellerSettings({ onThemeChange, onLanguageChange }) {
  const { s } = useSellerT(SETTINGS_STRINGS);
  const prefs = usePreferences();
  const { lang, theme } = prefs;
  const setLang = onLanguageChange ?? prefs.setLang;
  const setTheme = onThemeChange ?? prefs.setTheme;
  const [active, setActive] = useState('account');
  const [saved, setSaved] = useState(null);
  const [drafts, setDrafts] = useState(null);
  const [errors, setErrors] = useState({});
  const [toast, setToast] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [typed, setTyped] = useState('');
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwShow, setPwShow] = useState(false);
  const [pwErr, setPwErr] = useState({});

  useEffect(() => {
    const base = { ...INITIAL_SETTINGS, appearance: { ...INITIAL_SETTINGS.appearance, language: lang, theme } };
    setSaved(base);
    setDrafts(base);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!drafts) return <div className={styles.root} aria-busy="true" />;

  const say = (text, type) => setToast({ text, type });
  const draft = drafts[active];
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved[active]);
  const set = (key, value) => {
    setDrafts((d) => ({ ...d, [active]: { ...d[active], [key]: value } }));
    setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
  };
  const err = (key) => (errors[key] ? s(errors[key]) : undefined);

  const save = () => {
    const found = VALIDATORS[active]?.(draft) ?? {};
    setErrors(found);
    if (Object.keys(found).length) return say(s('fixErrors'), 'error');
    if (active === 'appearance') {
      if (draft.language !== lang) setLang(draft.language);
      if (draft.theme !== theme) setTheme(draft.theme);
    }
    setSaved((v) => ({ ...v, [active]: draft }));
    say(s('saved'));
  };
  const cancel = () => {
    setDrafts((d) => ({ ...d, [active]: saved[active] }));
    setErrors({});
  };
  const pickImage = (key) => (file) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) return say(s('imgType'), 'error');
    if (file.size > 2 * 1024 * 1024) return say(s('imgSize'), 'error');
    set(key, URL.createObjectURL(file));
  };
  const submitPassword = () => {
    const found = validatePassword(pw);
    setPwErr(found);
    if (Object.keys(found).length) return;
    setPw({ current: '', next: '', confirm: '' });
    say(s('pwDone'));
  };
  const closeDialog = () => { setDialog(null); setTyped(''); };
  const nameInitials = (v) => (v || '?').split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const text = (key, props = {}) => <input className={styles.input} value={draft[key]} onChange={(e) => set(key, e.target.value)} aria-invalid={!!errors[key]} {...props} />;
  const select = (key, options) => (
    <select className={styles.input} value={draft[key]} onChange={(e) => set(key, e.target.value)}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );

  return (
    <div className={styles.root}>
      <p className={styles.demo}><i aria-hidden="true" />{s('demo')}</p>

      <div className={styles.layout}>
        <nav className={styles.nav} aria-label={s('title')}>
          {SECTIONS.map((k) => (
            <button key={k} type="button" aria-current={active === k ? 'page' : undefined} className={`${styles.navBtn} ${active === k ? styles.navOn : ''}`} onClick={() => { setActive(k); setErrors({}); }}>
              {s(`sec_${k}`)}
              {JSON.stringify(drafts[k]) !== JSON.stringify(saved[k]) && <i className={styles.dot} aria-label={s('unsaved')} />}
            </button>
          ))}
        </nav>

        <section className={styles.panel}>
          <header className={styles.head}>
            <h2>{s(`sec_${active}`)}</h2>
            <p>{s(`d_${active}`)}</p>
          </header>

          {active === 'account' && (
            <>
              <ImagePicker s={s} round label={s('picture')} value={draft.avatar} initials={nameInitials(draft.fullName)} onPick={pickImage('avatar')} onClear={() => set('avatar', null)} />
              <div className={styles.grid}>
                <Field label={s('fullName')} error={err('fullName')}>{text('fullName', { autoComplete: 'name' })}</Field>
                <Field label={s('username')} error={err('username')}>{text('username', { autoComplete: 'username', dir: 'ltr' })}</Field>
                <Field label={s('email')} error={err('email')}>{text('email', { type: 'email', dir: 'ltr', autoComplete: 'email' })}</Field>
                <Field label={s('phone')} error={err('phone')}>{text('phone', { type: 'tel', dir: 'ltr', autoComplete: 'tel' })}</Field>
              </div>
              <h3 className={styles.sub}>{s('accountInfo')}</h3>
              <dl className={styles.info}>
                <div><dt>{s('accId')}</dt><dd dir="ltr">SLR-20418</dd></div>
                <div><dt>{s('accRole')}</dt><dd>{s('accRoleVal')}</dd></div>
                <div><dt>{s('accSince')}</dt><dd>2025</dd></div>
                <div><dt>{s('accStatus')}</dt><dd className={styles.ok}>{s('accStatusVal')}</dd></div>
              </dl>
            </>
          )}

          {active === 'business' && (
            <>
              <ImagePicker s={s} label={s('logo')} value={draft.logo} initials={nameInitials(draft.company)} onPick={pickImage('logo')} onClear={() => set('logo', null)} />
              <div className={styles.grid}>
                <Field label={s('company')} error={err('company')}>{text('company')}</Field>
                <Field label={s('bizType')}>{select('type', ['individual', 'company', 'factory', 'wholesaler'].map((v) => [v, s(`biz_${v}`)]))}</Field>
                <Field full label={s('description')} error={err('description')} hint={`${draft.description.length}/500`}>
                  <textarea className={styles.input} rows={4} value={draft.description} onChange={(e) => set('description', e.target.value)} aria-invalid={!!errors.description} />
                </Field>
                <Field full label={s('address')} error={err('address')}>{text('address')}</Field>
                <Field label={s('contactEmail')} error={err('email')}>{text('email', { type: 'email', dir: 'ltr' })}</Field>
                <Field label={s('contactPhone')} error={err('phone')}>{text('phone', { type: 'tel', dir: 'ltr' })}</Field>
                <Field full label={s('website')}>{text('website', { type: 'url', dir: 'ltr', placeholder: 'https://' })}</Field>
              </div>
            </>
          )}

          {active === 'security' && (
            <>
              <h3 className={styles.sub}>{s('changePassword')}</h3>
              <div className={styles.grid}>
                <Field full label={s('currentPw')} error={pwErr.current && s(pwErr.current)}>
                  <input className={styles.input} type={pwShow ? 'text' : 'password'} autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
                </Field>
                <Field label={s('newPw')} error={pwErr.next && s(pwErr.next)} hint={s('pwStrength')}>
                  <input className={styles.input} type={pwShow ? 'text' : 'password'} autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
                </Field>
                <Field label={s('confirmPw')} error={pwErr.confirm && s(pwErr.confirm)}>
                  <input className={styles.input} type={pwShow ? 'text' : 'password'} autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
                </Field>
              </div>
              <div className={styles.row}>
                <label className={styles.check}><input type="checkbox" checked={pwShow} onChange={(e) => setPwShow(e.target.checked)} />{s('showPw')}</label>
                <button type="button" className={styles.primary} onClick={submitPassword}>{s('updatePw')}</button>
              </div>

              <h3 className={styles.sub}>{s('twoFactor')}</h3>
              <Toggle checked={draft.twoFactor} onChange={(v) => set('twoFactor', v)} label={s('twoFactor')} hint={s('twoFactorHint')} />
              {draft.twoFactor && <div className={styles.grid}><Field label={s('method')}>{select('method', [['app', s('m_app')], ['sms', s('m_sms')]])}</Field></div>}

              <h3 className={styles.sub}>{s('loginPrefs')}</h3>
              <Toggle checked={draft.loginAlerts} onChange={(v) => set('loginAlerts', v)} label={s('loginAlerts')} />
              <Toggle checked={draft.remember} onChange={(v) => set('remember', v)} label={s('rememberDevice')} />
              <div className={styles.grid}><Field label={s('timeout')}>{select('timeout', [['15', s('t_15')], ['60', s('t_60')], ['480', s('t_480')]])}</Field></div>
              <div className={styles.row}><button type="button" className={styles.ghost} onClick={() => say(s('signedOut'))}>{s('signOutOthers')}</button></div>
            </>
          )}

          {active === 'notifications' && (
            <>
              <h3 className={styles.sub}>{s('events')}</h3>
              {NOTIFY_EVENTS.map((k) => <Toggle key={k} checked={draft[k]} onChange={(v) => set(k, v)} label={s(`n_${k}`)} hint={s(`n_${k}D`)} />)}
              <h3 className={styles.sub}>{s('channels')}</h3>
              <Toggle checked={draft.email} onChange={(v) => set('email', v)} label={s('c_email')} />
              <Toggle checked={draft.inApp} onChange={(v) => set('inApp', v)} label={s('c_inApp')} />
            </>
          )}

          {active === 'shipping' && (
            <>
              <div className={styles.grid}>
                <Field full label={s('pickup')} error={err('address')}>{text('address')}</Field>
                <Field label={s('city')} error={err('city')}>{text('city')}</Field>
                <Field label={s('handling')}>{select('handling', [['1', s('h_1')], ['2', s('h_2')], ['3', s('h_3')]])}</Field>
                <Field label={s('shipContact')} error={err('contact')}>{text('contact')}</Field>
                <Field label={s('shipPhone')} error={err('phone')}>{text('phone', { type: 'tel', dir: 'ltr' })}</Field>
              </div>
              <h3 className={styles.sub}>{s('deliveryOptions')}</h3>
              {['standard', 'express', 'pickup'].map((k) => <Toggle key={k} checked={draft[k]} onChange={(v) => set(k, v)} label={s(`o_${k}`)} />)}
              {errors.options && <small className={styles.error} role="alert">{s(errors.options)}</small>}
              <div className={styles.grid}>
                <Field full label={s('packNote')}><textarea className={styles.input} rows={3} value={draft.packNote} onChange={(e) => set('packNote', e.target.value)} /></Field>
              </div>
            </>
          )}

          {active === 'payment' && (
            <>
              <h3 className={styles.sub}>{s('methods')}</h3>
              <ul className={styles.methods}>
                <li><strong>{s('pm_checkout')}</strong><small>{s('pm_checkoutD')}</small></li>
                <li><strong>{s('pm_payout')}</strong><small>{s('pm_payoutD')}</small></li>
              </ul>
              <p className={styles.notice}>{s('noCreds')}</p>
              <h3 className={styles.sub}>{s('txPrefs')}</h3>
              <div className={styles.grid}><Field label={s('payoutSchedule')}>{select('schedule', [['weekly', s('p_weekly')], ['biweekly', s('p_biweekly')], ['monthly', s('p_monthly')]])}</Field></div>
              <Toggle checked={draft.payNotifs} onChange={(v) => set('payNotifs', v)} label={s('payNotifs')} />
              <Toggle checked={draft.receipts} onChange={(v) => set('receipts', v)} label={s('receipts')} />
            </>
          )}

          {active === 'appearance' && (
            <>
              <div className={styles.grid}>
                <Field label={s('language')}>{select('language', [['ar', 'العربية'], ['en', 'English']])}</Field>
                <Field label={s('theme')}>{select('theme', [['light', s('light')], ['dark', s('dark')]])}</Field>
              </div>
              <p className={styles.hint}>{s('themeNote')}</p>
              <h3 className={styles.sub}>{s('display')}</h3>
              <div className={styles.grid}>
                <Field label={s('density')}>{select('density', [['comfortable', s('d_comfortable')], ['compact', s('d_compact')]])}</Field>
                <Field label={s('perPage')}>{select('perPage', [['10', '10'], ['20', '20'], ['50', '50']])}</Field>
              </div>
            </>
          )}

          {active === 'privacy' && (
            <>
              <div className={styles.grid}>
                <Field full label={s('visibility')}>{select('visibility', [['public', s('v_public')], ['registered', s('v_registered')], ['private', s('v_private')]])}</Field>
              </div>
              <Toggle checked={draft.showEmail} onChange={(v) => set('showEmail', v)} label={s('showEmail')} />
              <Toggle checked={draft.showPhone} onChange={(v) => set('showPhone', v)} label={s('showPhone')} />
              <Toggle checked={draft.allowMessages} onChange={(v) => set('allowMessages', v)} label={s('allowMessages')} />
              <Toggle checked={draft.analytics} onChange={(v) => set('analytics', v)} label={s('analytics')} />
              <h3 className={styles.sub}>{s('danger')}</h3>
              <div className={styles.dangerBox}>
                <div><strong>{s('deactivate')}</strong><small>{s('deactivateD')}</small></div>
                <button type="button" className={styles.dangerBtn} onClick={() => setDialog('deactivate')}>{s('deactivate')}</button>
              </div>
              <div className={styles.dangerBox}>
                <div><strong>{s('deleteAcc')}</strong><small>{s('deleteD')}</small></div>
                <button type="button" className={styles.dangerBtn} onClick={() => setDialog('delete')}>{s('deleteAcc')}</button>
              </div>
            </>
          )}

          <footer className={styles.bar}>
              {dirty && <span className={styles.unsaved}>{s('unsaved')}</span>}
              <button type="button" className={styles.ghost} onClick={cancel} disabled={!dirty}>{s('cancel')}</button>
              <button type="button" className={styles.primary} onClick={save} disabled={!dirty}>{s('save')}</button>
            </footer>
        </section>
      </div>

      {dialog && (
        <ConfirmDialog
          danger
          confirmDisabled={dialog === 'delete' && typed !== s('delWord')}
          title={s(dialog === 'delete' ? 'delTitle' : 'deactTitle')}
          text={s(dialog === 'delete' ? 'delText' : 'deactText')}
          confirmLabel={s('confirm')}
          cancelLabel={s('cancel')}
          onCancel={closeDialog}
          onConfirm={() => {
            if (dialog === 'delete' && typed !== s('delWord')) return;
            closeDialog();
            say(s('demoNoAction'));
          }}
        >
          {dialog === 'delete' && <input className={styles.input} style={{ marginBlockStart: 14, inlineSize: '100%' }} dir="ltr" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={s('delWord')} aria-label={s('delWord')} />}
        </ConfirmDialog>
      )}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
