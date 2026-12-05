import { useCallback, useEffect, useRef, useState } from 'react';
import FlairButton from '@bikia/ui/FlairButton';
import { ensureAccessToken } from '../../../../../web/api/client';
import {
  createAddress,
  deleteAddress,
  getAddresses,
  setDefaultAddress,
  updateAddress,
} from '../../../../../web/api/auth';
import { createTranslator, governoratesFor } from '@bikia/i18n/dictionaries';
import { ConfirmDialog, Modal, Toast } from '../Orders/components/Feedback';
import PageIntro from '../AdminShared/PageIntro';
import AddressMapPicker from './AddressMapPicker';
import '../AdminShared/admin-sections.css';

const BLANK = { gov: '', city: '', street: '', building: '', details: '', phone: '', latitude: null, longitude: null };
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

function AddressForm({ s, lang, initial, busy = false, submitError = '', onSubmit, onCancel }) {
  const [form, setForm] = useState({ ...BLANK, ...initial });
  const [errors, setErrors] = useState({});
  const [mapOpen, setMapOpen] = useState(false);
  const set = (key) => (ev) => {
    const value = ev.target.value;
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((er) => (er[key] ? { ...er, [key]: undefined } : er));
  };
  const applyPick = (picked) => {
    setForm((f) => ({
      ...f,
      latitude: picked.latitude,
      longitude: picked.longitude,
      gov: picked.gov ?? f.gov,
      city: picked.city || f.city,
      street: picked.street || f.street,
      building: picked.building || f.building,
      details: f.details.trim() ? f.details : picked.details || f.details,
    }));
    setErrors({});
    setMapOpen(false);
  };
  const submit = (ev) => {
    ev.preventDefault();
    if (busy) return;
    const found = validate(form, s);
    setErrors(found);
    if (Object.keys(found).length === 0) onSubmit({ ...form, gov: Number(form.gov) });
  };
  const field = (key, label, props = {}) => (
    <label className={`ux-field ${props.wide ? 'ux-wide' : ''}`}>
      <span>{label}</span>
      {props.as === 'select' ? (
        <select value={form[key]} onChange={set(key)} aria-invalid={Boolean(errors[key])} disabled={busy}>
          <option value="">{s('select')}</option>
          {governoratesFor(lang).map((g, i) => <option key={g} value={i}>{g}</option>)}
        </select>
      ) : props.as === 'textarea' ? (
        <textarea rows={3} value={form[key]} onChange={set(key)} aria-invalid={Boolean(errors[key])} disabled={busy} />
      ) : (
        <input type={props.type ?? 'text'} inputMode={props.inputMode} value={form[key]} onChange={set(key)} aria-invalid={Boolean(errors[key])} dir={props.ltr ? 'ltr' : undefined} disabled={busy} />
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
      {field('phone', s('phone'), { type: 'tel', inputMode: 'tel', ltr: true })}
      <div className="adr-mapRow ux-wide">
        <FlairButton type="button" className="ux-btnFlair ux-btnFlairSm ux-btnFlairSoft" disabled={busy} onClick={() => setMapOpen(true)}>
          {s('map.open')}
        </FlairButton>
        <span className="adr-mapPoint">
          {form.latitude != null && form.longitude != null
            ? `${Number(form.latitude).toFixed(5)}, ${Number(form.longitude).toFixed(5)}`
            : s('map.none')}
        </span>
      </div>
      {submitError && <p className="db-notice db-notice_error ux-wide" role="alert">{submitError}</p>}
      <div className="ux-formFoot ux-wide">
        <FlairButton type="button" className="ux-btnFlair" disabled={busy} onClick={onCancel}>
          {s('cancel')}
        </FlairButton>
        <FlairButton type="submit" className="ux-btnFlair" disabled={busy}>
          {busy ? s('saving') : s('save')}
        </FlairButton>
      </div>
      {mapOpen && (
        <Modal wide title={s('map.title')} closeLabel={s('close')} onClose={() => setMapOpen(false)}>
          <AddressMapPicker s={s} latitude={form.latitude} longitude={form.longitude} onPick={applyPick} onCancel={() => setMapOpen(false)} />
        </Modal>
      )}
    </form>
  );
}

export default function AdminAddresses({ lang = 'en', hideTitle = false }) {
  const { s, dir } = createTranslator(lang, 'addr');
  const sRef = useRef(s);
  sRef.current = s;
  const govList = governoratesFor(lang);
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [formError, setFormError] = useState('');
  const [removing, setRemoving] = useState(null);
  const [toast, setToast] = useState(null);
  const closeToast = useCallback(() => setToast(null), []);
  const say = (text) => setToast({ text, k: Date.now() });

  const loadAddresses = useCallback(async () => {
    const token = await ensureAccessToken();
    if (!token) {
      setList([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await getAddresses();
      const rows = Array.isArray(res?.data?.addresses) ? res.data.addresses : [];
      setList(rows);
    } catch {
      setToast({ text: sRef.current('loadErr'), k: Date.now() });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAddresses();
    const sync = () => {
      loadAddresses();
    };
    window.addEventListener('bikia-auth-change', sync);
    window.addEventListener('bikia:addresses-updated', sync);
    return () => {
      window.removeEventListener('bikia-auth-change', sync);
      window.removeEventListener('bikia:addresses-updated', sync);
    };
  }, [loadAddresses]);

  const openModal = (target) => {
    setFormError('');
    setEditing(target);
  };

  const notifyAddressesUpdated = () => {
    window.dispatchEvent(new Event('bikia:addresses-updated'));
  };

  const save = async (values) => {
    setBusy(true);
    setFormError('');
    try {
      if (editing === 'new') {
        const res = await createAddress(values);
        const created = res?.data?.address;
        if (created) {
          setList((l) => [created, ...l.map((item) => (created.isDefault ? { ...item, isDefault: false } : item))]);
        }
      } else {
        const res = await updateAddress(editing.id, values);
        const updated = res?.data?.address;
        if (updated) {
          setList((l) => l.map((a) => (a.id === updated.id ? updated : a)));
        }
      }
      setEditing(null);
      notifyAddressesUpdated();
      say(s('savedToast'));
    } catch (err) {
      setFormError(err?.message || s('saveErr'));
    } finally {
      setBusy(false);
    }
  };

  const makeDefault = async (id) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await setDefaultAddress(id);
      const updated = res?.data?.address;
      if (updated) {
        setList((l) => l.map((a) => ({ ...a, isDefault: a.id === updated.id })));
        notifyAddressesUpdated();
        say(s('defaultToast'));
      }
    } catch (err) {
      say(err?.message || s('saveErr'));
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!removing || busy) return;
    setBusy(true);
    try {
      await deleteAddress(removing.id);
      setRemoving(null);
      await loadAddresses();
      notifyAddressesUpdated();
      say(s('deletedToast'));
    } catch (err) {
      say(err?.message || s('saveErr'));
    } finally {
      setBusy(false);
    }
  };

  const sorted = [...list].sort((a, b) => Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault)));

  return (
    <div className="ux-root" dir={dir}>
      <PageIntro
        title={hideTitle ? null : s('title')}
        subtitle={s('subtitle')}
        actions={
          <FlairButton type="button" className="ux-btnFlair" onClick={() => openModal('new')}>
            + {s('add')}
          </FlairButton>
        }
      />

      {loading ? (
        <ul className="adr-grid" aria-hidden="true">
          {Array.from({ length: 4 }).map((_, index) => (
            <li key={index} className="adr-card">
              <span className="adr-skel adr-skelLine" style={{ inlineSize: '45%', blockSize: '16px' }} />
              <span className="adr-skel adr-skelLine adr-skelLineW85" />
              <span className="adr-skel adr-skelLine adr-skelLineW60" />
              <span className="adr-skel adr-skelLine adr-skelLineW40" />
            </li>
          ))}
        </ul>
      ) : sorted.length === 0 ? (
        <div className="so-empty"><strong>{s('emptyTitle')}</strong></div>
      ) : (
        <ul className="adr-grid">
          {sorted.map((a) => (
            <li key={a.id} className={`adr-card ${a.isDefault ? 'adr-default' : ''}`}>
              <div className="adr-top">
                <span className="adr-pin"><PinIcon /></span>
                <div className="adr-head">
                  <strong>{govList[a.gov] ?? ''} · {a.city}</strong>
                  {a.isDefault && <span className="ux-badge">{s('default')}</span>}
                </div>
              </div>
              <p className="adr-line">{a.street}, {s('building')} {a.building}</p>
              <p className="adr-details">{a.details}</p>
              <p className="adr-phone" dir="ltr">{a.phone}</p>
              <div className="adr-actions">
                {!a.isDefault && (
                  <FlairButton type="button" className="ux-btnFlair ux-btnFlairSm" disabled={busy} onClick={() => makeDefault(a.id)}>
                    {s('makeDefault')}
                  </FlairButton>
                )}
                <FlairButton type="button" className="ux-btnFlair ux-btnFlairSm ux-btnFlairSoft" disabled={busy} onClick={() => openModal(a)}>
                  {s('edit')}
                </FlairButton>
                <FlairButton type="button" className="ux-btnFlair ux-btnFlairSm ux-btnFlairDanger" disabled={busy} onClick={() => setRemoving(a)}>
                  {s('delete')}
                </FlairButton>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <Modal wide title={editing === 'new' ? s('addTitle') : s('editTitle')} closeLabel={s('close')} onClose={() => (!busy ? setEditing(null) : null)}>
          <AddressForm
            s={s}
            lang={lang}
            initial={editing === 'new' ? BLANK : editing}
            busy={busy}
            submitError={formError}
            onSubmit={save}
            onCancel={() => setEditing(null)}
          />
        </Modal>
      )}
      {removing && (
        <ConfirmDialog
          danger
          title={s('deleteTitle')}
          text={s('deleteText')}
          confirmLabel={s('confirmDelete')}
          cancelLabel={s('keep')}
          onConfirm={confirmDelete}
          onCancel={() => (!busy ? setRemoving(null) : null)}
        />
      )}
      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}
