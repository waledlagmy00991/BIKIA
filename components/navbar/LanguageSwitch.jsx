'use client';
import { useRef } from 'react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import styles from './Navbar.module.css';

// AR on the left, EN on the right, in both text directions (the control forces direction: ltr so the thumb maths stays physical).
const OPTIONS = [['ar', 'AR', 'nav.langAr'], ['en', 'EN', 'nav.langEn']];

/** Arabic / English segmented switch with a sliding thumb. A real radio group: arrow keys move between the two. */
export default function LanguageSwitch() {
  const { lang, setLang, t } = usePreferences();
  const refs = useRef({});
  const onKeyDown = (e) => {
    const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    const next = lang === 'en' ? 'ar' : 'en';
    setLang(next);
    refs.current[next]?.focus();
  };
  return (
    <div className={styles.langSwitch} role="radiogroup" aria-label={t('nav.language')} data-lang={lang} onKeyDown={onKeyDown}>
      <span className={styles.langThumb} aria-hidden />
      {OPTIONS.map(([code, label, name]) => (
        <button
          key={code}
          ref={(el) => { refs.current[code] = el; }}
          type="button"
          role="radio"
          aria-checked={lang === code}
          aria-label={t(name)}
          tabIndex={lang === code ? 0 : -1}
          lang={code}
          className={styles.langBtn}
          onClick={() => setLang(code)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
