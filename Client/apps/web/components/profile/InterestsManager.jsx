'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getProfileInterests,
  requestProfileInterest,
  updateProfileInterests,
} from '@/api/auth';
import { getCategories } from '@/api/listings';
import s from './InterestsManager.module.css';

const STATUS_KEYS = {
  PENDING: 'prof.interestPending',
  APPROVED: 'prof.interestApproved',
  REJECTED: 'prof.interestRejected',
};

export default function InterestsManager({ t, onChange }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [categories, setCategories] = useState([]);
  const [selected, setSelected] = useState([]);
  const [requests, setRequests] = useState([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [otherOpen, setOtherOpen] = useState(false);
  const [otherText, setOtherText] = useState('');
  const [busy, setBusy] = useState(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const emitChange = useCallback((names) => onChangeRef.current?.(names), []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [catsRes, interestsRes] = await Promise.all([
        getCategories().catch(() => null),
        getProfileInterests(),
      ]);
      setCategories(Array.isArray(catsRes?.data) ? catsRes.data : []);
      const data = interestsRes?.data ?? {};
      const cats = Array.isArray(data.categories) ? data.categories : [];
      setSelected(cats);
      setRequests(Array.isArray(data.requests) ? data.requests : []);
      emitChange(cats.map((item) => item.name).join('، '));
    } catch {
      setError(t('prof.err.load'));
    } finally {
      setLoading(false);
    }
  }, [t, emitChange]);

  useEffect(() => {
    load();
  }, [load]);

  const saveSelection = async (next) => {
    const previous = selected;
    setSelected(next);
    setBusy(true);
    setError('');
    try {
      const res = await updateProfileInterests({ categoryIds: next.map((c) => c.id) });
      const data = res?.data ?? {};
      if (Array.isArray(data.categories)) {
        setSelected(data.categories);
        emitChange(data.categories.map((item) => item.name).join('، '));
      }
      if (Array.isArray(data.requests)) setRequests(data.requests);
    } catch (err) {
      setSelected(previous);
      setError(err?.data?.message || t('prof.err.save'));
    } finally {
      setBusy(false);
    }
  };

  const toggle = (category) => {
    const exists = selected.some((item) => item.id === category.id);
    saveSelection(
      exists
        ? selected.filter((item) => item.id !== category.id)
        : [...selected, { id: category.id, name: category.name }],
    );
  };

  const submitOther = async () => {
    const name = otherText.trim();
    if (name.length < 2 || busy) return;
    setBusy(true);
    setError('');
    try {
      await requestProfileInterest(name);
      setOtherText('');
      setOtherOpen(false);
      await load();
    } catch (err) {
      setError(err?.data?.message || t('prof.err.save'));
    } finally {
      setBusy(false);
    }
  };

  const available = categories.filter(
    (cat) => !selected.some((item) => item.id === cat.id),
  );

  if (loading) {
    return <div className={s.loading}>{t('prof.loading')}</div>;
  }

  return (
    <div className={s.root}>
      <div className={s.selectedRow}>
        {selected.length === 0 && <span className={s.muted}>{t('prof.interestsEmpty')}</span>}
        {selected.map((item) => (
          <span key={item.id} className={s.chip}>
            {item.name}
            <button
              type="button"
              className={s.chipRemove}
              aria-label={t('prof.interestRemove')}
              disabled={busy}
              onClick={() => toggle({ id: item.id, name: item.name })}
            >
              ×
            </button>
          </span>
        ))}
      </div>

      <div className={s.actions}>
        <button
          type="button"
          className={s.addBtn}
          disabled={busy || available.length === 0}
          onClick={() => setPickerOpen((open) => !open)}
        >
          {t('prof.interestAdd')}
        </button>
        <button
          type="button"
          className={s.addBtn}
          disabled={busy}
          onClick={() => setOtherOpen((open) => !open)}
        >
          {t('prof.interestOther')}
        </button>
      </div>

      {pickerOpen && available.length > 0 && (
        <div className={s.picker} role="group" aria-label={t('prof.interestAdd')}>
          {available.map((cat) => (
            <button key={cat.id} type="button" className={s.pick} disabled={busy} onClick={() => toggle(cat)}>
              {cat.name}
            </button>
          ))}
        </div>
      )}

      {otherOpen && (
        <div className={s.otherRow}>
          <input
            type="text"
            className={s.otherInput}
            value={otherText}
            maxLength={120}
            placeholder={t('prof.interestOtherPh')}
            disabled={busy}
            onChange={(e) => setOtherText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                submitOther();
              }
            }}
          />
          <button type="button" className={s.addBtn} disabled={busy || otherText.trim().length < 2} onClick={submitOther}>
            {t('prof.interestRequest')}
          </button>
        </div>
      )}

      {requests.length > 0 && (
        <ul className={s.requests}>
          {requests.map((req) => (
            <li key={req.id} className={s.requestItem}>
              <span className={s.requestName}>{req.category?.name ?? req.name}</span>
              <span className={`${s.status} ${s[`status_${req.status}`] ?? ''}`}>
                {t(STATUS_KEYS[req.status] ?? 'prof.interestPending')}
              </span>
              {req.reviewNote && <span className={s.requestNote}>{req.reviewNote}</span>}
            </li>
          ))}
        </ul>
      )}

      {error && <p className={s.error} role="alert">{error}</p>}
    </div>
  );
}
