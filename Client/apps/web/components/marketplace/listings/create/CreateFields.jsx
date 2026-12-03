'use client';
import { Children, useEffect, useRef, useState } from 'react';
import mk from '../listings.module.css';
import s from './CreateListing.module.css';

const Caret = () => (
  <svg className={mk.caret} viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export function Field({ id, label, hint, error, children, full }) {
  return (
    <div className={`${mk.fGroup} ${full ? s.full : ''}`}>
      <label className={mk.fLabel} htmlFor={id}>
        {label}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className={s.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-err`} className={s.err} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export const describe = (id, error, hint) => (error ? `${id}-err` : hint ? `${id}-hint` : undefined);

export function TextInput({ id, value, onChange, error, hint, inputMode, placeholder, maxLength, className }) {
  return <input id={id} className={className ? `${mk.field} ${className}` : mk.field} type="text" value={value} inputMode={inputMode} placeholder={placeholder} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} aria-describedby={describe(id, error, hint)} />;
}

export function TextArea({ id, value, onChange, error, hint, placeholder, maxLength }) {
  return <textarea id={id} className={`${mk.field} ${s.area}`} value={value} placeholder={placeholder} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} aria-describedby={describe(id, error, hint)} />;
}

function readOptions(children) {
  const groups = [];
  let loose = null;
  Children.toArray(children).forEach((c) => {
    if (c.type === 'optgroup') {
      groups.push({
        label: c.props.label,
        options: Children.toArray(c.props.children).map((o) => ({
          value: o.props.value,
          label: String(o.props.children),
        })),
      });
      loose = null;
    } else {
      if (!loose) groups.push((loose = { label: '', options: [] }));
      loose.options.push({
        value: c.props.value,
        label: String(c.props.children),
      });
    }
  });
  return groups;
}

export function Select({ id, value, onChange, error, hint, placeholder, children, preferUp }) {
  const groups = readOptions(children);
  const flat = groups.flatMap((g) => g.options);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [up, setUp] = useState(false);
  const [maxH, setMaxH] = useState(0);
  const wrap = useRef(null);
  const list = useRef(null);
  const typed = useRef({ text: '', at: 0 });
  const selected = flat.find((o) => o.value === value);

  const close = () => setOpen(false);
  const openList = () => {
    const r = wrap.current.getBoundingClientRect();
    if (preferUp) {
      const above = r.top - 88;
      const below = window.innerHeight - r.bottom - 16;
      const goUp = above >= 200 || above > below;
      setUp(goUp);
      setMaxH(Math.max(160, Math.min(280, goUp ? above : below)));
    } else setUp(r.bottom + 290 > window.innerHeight && r.top > 290);
    setActive(
      Math.max(
        flat.findIndex((o) => o.value === value),
        0,
      ),
    );
    setOpen(true);
  };
  const pick = (o) => {
    onChange(o.value);
    close();
    wrap.current.querySelector('button').focus();
  };

  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => {
      if (!wrap.current.contains(e.target)) close();
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  useEffect(() => {
    if (open) list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const onKeyDown = (e) => {
    const last = flat.length - 1;
    if (e.key === 'Escape') return close();
    if (e.key === 'Tab') return close();
    if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' '].includes(e.key)) e.preventDefault();
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) openList();
      return undefined;
    }
    if (e.key === 'ArrowDown') setActive((i) => Math.min(i + 1, last));
    else if (e.key === 'ArrowUp') setActive((i) => Math.max(i - 1, 0));
    else if (e.key === 'Home') setActive(0);
    else if (e.key === 'End') setActive(last);
    else if (e.key === 'Enter' || e.key === ' ') {
      if (flat[active]) pick(flat[active]);
    } else if (e.key.length === 1) {
      const now = Date.now();
      typed.current = {
        text: (now - typed.current.at < 700 ? typed.current.text : '') + e.key.toLowerCase(),
        at: now,
      };
      const i = flat.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
      if (i >= 0) setActive(i);
    }
    return undefined;
  };

  let index = -1;
  return (
    <div className={`${mk.selectWrap} ${s.sel} ${up ? s.selUp : ''}`} data-open={open} ref={wrap} style={maxH ? { '--menu-max': `${maxH}px` } : undefined}>
      <button type="button" id={id} className={`${mk.field} ${s.selBtn} ${selected ? '' : s.selEmpty}`} role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-list`} aria-activedescendant={open && active >= 0 ? `${id}-o${active}` : undefined} aria-invalid={!!error} aria-describedby={describe(id, error, hint)} onClick={() => (open ? close() : openList())} onKeyDown={onKeyDown}>
        <span>{selected ? selected.label : placeholder}</span>
      </button>
      <Caret />
      <ul id={`${id}-list`} ref={list} className={s.menu} role="listbox" tabIndex={-1} aria-hidden={!open}>
        {groups.map((g, gi) => (
          <li key={gi} role="presentation">
            {g.label && <span className={s.menuGroup}>{g.label}</span>}
            <ul role="group" aria-label={g.label || undefined} className={s.menuGroupList}>
              {g.options.map((o) => {
                index += 1;
                const i = index;
                const on = o.value === value;
                return (
                  <li key={o.value} id={`${id}-o${i}`} role="option" aria-selected={on} data-active={i === active} className={`${s.option} ${on ? s.optionOn : ''}`} onPointerEnter={() => setActive(i)} onClick={() => pick(o)}>
                    <span>{o.label}</span>
                    {on && (
                      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="m5 12 5 5 9-10" />
                      </svg>
                    )}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Choice({ name, legend, options, value, onChange, error, hint, full, spaced }) {
  const id = `c-${name}`;
  return (
    <fieldset className={`${mk.fGroup} ${full ? s.full : ''}`} aria-invalid={!!error} aria-describedby={describe(id, error, hint)}>
      <legend className={mk.fLabel}>{legend}</legend>
      <div className={`${s.choices} ${spaced ? s.choicesSpaced : ''}`}>
        {options.map((o) => (
          <label key={o.value} className={s.choice}>
            <input type="radio" name={name} value={o.value} checked={value === o.value} disabled={o.disabled} onChange={() => onChange(o.value)} />
            <span className={s.choiceText}>
              <b>{o.label}</b>
              {o.hint && <small>{o.hint}</small>}
            </span>
          </label>
        ))}
      </div>
      {hint && !error && (
        <p id={`${id}-hint`} className={s.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-err`} className={s.err} role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
