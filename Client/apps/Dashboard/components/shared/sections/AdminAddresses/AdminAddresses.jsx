import { useCallback, useState } from 'react';
import { ConfirmDialog, Modal, Toast } from '../Orders/components/Feedback';
import { useStrings } from '../Orders/useStrings';
import PageIntro from '../AdminShared/PageIntro';
import '../AdminShared/admin-sections.css';
import { ADDR_STRINGS, GOVERNORATES, MOCK_ADDRESSES } from './strings';

const BLANK = { gov: '', city: '', street: '', building: '', details: '', landmark: '', phone: '' };
const PHONE_RE = /^(?:\+?20|0)?1[0125]\d{8}$/;

function validate(form, s) {
  const e = {};
  if (form.gov === '') e.gov = s('req');
  if (!form.city.trim()) e.city = s('req');
  if (!form.street.trim()) e.street = s('req');
  if (!form.building.trim()) e.building = s('req');
  if (!form.details.trim()) e.details = s('req');
  else if (form.details.trim().length < 8) e.details = s('short');
  const phone = form.phone.replace(/[\s-]/g, '');
  if (!phone) e.phone = s('req');
  else if (!PHONE_RE.test(phone)) e.phone = s('phoneBad');
  return e;
}

function PinIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </svg>
  );
}

function AddressForm({ s, lang, initial, onSubmit, onCancel }) {
  const [form, setForm] = useState({ ...BLANK, ...initial });
  const [errors, setErrors] = useState({});
  const set = (key) => (ev) => {
    const value = ev.target.value;
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((er) => (er[key] ? { ...er, [key]: undefined } : er));
  };
  const submit = (ev) => {
    ev.preventDefault();
    const found = validate(form, s);
    setErrors(found);
    if (Object.keys(found).length === 0) onSubmit({ ...form, gov: Number(form.gov) });
  };
  const field = (key, label, props = {}) => (
    <label className={`ux-field ${props.wide ? 'ux-wide' : ''}`}>
      <span>{label}</span>
      {props.as === 'select' ? (
        <select value={form[key]} onChange={set(key)} aria-invalid={Boolean(errors[key])}>
          <option value="">{s('select')}</option>
          {GOVERNORATES[lang === 'ar' ? 'ar' : 'en'].map((g, i) => <option key={g} value={i}>{g}</option>)}
        </select>
      ) : props.as === 'textarea' ? (
        <textarea rows={3} value={form[key]} onChange={set(key)} aria-invalid={Boolean(errors[key])} />
      ) : (
        <input type={props.type ?? 'text'} inputMode={props.inputMode} value={form[key]} onChange={set(key)} aria-invalid={Boolean(errors[key])} dir={props.ltr ? 'ltr' : undefined} />
      )}
      {errors[key] && <em role="alert">{errors[key]}</em>}
    </label>
  );
  return (
    <form id="address-form" className="ux-form" onSubmit={submit} noValidate>
      {field('gov', s('governorate'), { as: 'select' })}
      {field('city', s('city'))}
      {field('street', s('street'))}
      {field('building', s('building'))}
      {field('details', s('details'), { as: 'textarea', wide: true })}
      {field('landmark', s('landmark'))}
      {field('phone', s('phone'), { type: 'tel', inputMode: 'tel', ltr: true })}
      <div className="ux-formFoot ux-wide">
        <button type="button" className="so-btn" onClick={onCancel}>{s('cancel')}</button>
        <button type="submit" className="so-btn so-primary">{s('save')}</button>
      </div>
    </form>
  );
}

// My Addresses: local state only, no backend.
export default function AdminAddresses({ lang = 'en' }) {
  const { s, dir } = useStrings(ADDR_STRINGS, lang);
  const L = lang === 'ar' ? 'ar' : 'en';
  const [list, setList] = useState(MOCK_ADDRESSES);
  const [editing, setEditing] = useState(null); // null | 'new' | address
  const [removing, setRemoving] = useState(null);
  const [toast, setToast] = useState(null);
  const closeToast = useCallback(() => setToast(null), []);
  const say = (text) => setToast({ text, k: Date.now() });

  const save = (values) => {
    if (editing === 'new') {
      const id = `a${Date.now()}`;
      setList((l) => [...l, { ...values, id, isDefault: l.length === 0 }]);
    } else {
      setList((l) => l.map((a) => (a.id === editing.id ? { ...a, ...values } : a)));
    }
    setEditing(null);
    say(s('savedToast'));
  };
  const makeDefault = (id) => {
    setList((l) => l.map((a) => ({ ...a, isDefault: a.id === id })));
    say(s('defaultToast'));
  };
  const confirmDelete = () => {
    setList((l) => {
      const rest = l.filter((a) => a.id !== removing.id);
      if (removing.isDefault && rest.length) rest[0] = { ...rest[0], isDefault: true };
      return rest;
    });
    setRemoving(null);
    say(s('deletedToast'));
  };
  const sorted = [...list].sort((a, b) => Number(b.isDefault) - Number(a.isDefault));

  return (
    <div className="ux-root" dir={dir}>
      <PageIntro
        title={s('title')}
        subtitle={s('subtitle')}
        actions={<button type="button" className="ux-btn ux-btnPrimary" onClick={() => setEditing('new')}>+ {s('add')}</button>}
      />

      {sorted.length === 0 ? (
        <div className="so-empty"><strong>{s('emptyTitle')}</strong><span>{s('emptyDesc')}</span></div>
      ) : (
        <ul className="adr-grid">
          {sorted.map((a) => (
            <li key={a.id} className={`adr-card ${a.isDefault ? 'adr-default' : ''}`}>
              <div className="adr-top">
                <span className="adr-pin"><PinIcon /></span>
                <div className="adr-head">
                  <strong>{GOVERNORATES[L][a.gov]} · {a.city}</strong>
                  {a.isDefault && <span className="ux-badge">{s('default')}</span>}
                </div>
              </div>
              <p className="adr-line">{a.street}, {s('building')} {a.building}</p>
              <p className="adr-details">{a.details}</p>
              {a.landmark && <p className="adr-landmark">{a.landmark}</p>}
              <p className="adr-phone" dir="ltr">{a.phone}</p>
              <div className="adr-actions">
                {!a.isDefault && <button type="button" className="ux-btn" onClick={() => makeDefault(a.id)}>{s('makeDefault')}</button>}
                <button type="button" className="ux-btn" onClick={() => setEditing(a)}>{s('edit')}</button>
                <button type="button" className="ux-btn ux-btnDanger" onClick={() => setRemoving(a)}>{s('delete')}</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <Modal wide title={editing === 'new' ? s('addTitle') : s('editTitle')} closeLabel={s('close')} onClose={() => setEditing(null)}>
          <AddressForm s={s} lang={lang} initial={editing === 'new' ? BLANK : editing} onSubmit={save} onCancel={() => setEditing(null)} />
        </Modal>
      )}
      {removing && (
        <ConfirmDialog danger title={s('deleteTitle')} text={s('deleteText')} confirmLabel={s('confirmDelete')} cancelLabel={s('keep')} onConfirm={confirmDelete} onCancel={() => setRemoving(null)} />
      )}
      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}
