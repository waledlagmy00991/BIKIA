'use client';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import styles from './Navbar.module.css';

/*
   One click flips the whole site between dark and light (it calls the shared toggleTheme from PreferencesProvider, so
   there is no second theme state). The icon shows what a click will switch TO: a sun while dark, a moon while light.
   Which icon is visible is decided by CSS from html[data-theme], so the first paint is right before React runs.
*/
export default function ThemeToggle() {
  const { theme, toggleTheme, t } = usePreferences();
  const label = theme === 'light' ? t('nav.themeToDark') : t('nav.themeToLight');
  return (
    <button type="button" className={`${styles.bubble} ${styles.themeBtn}`} aria-label={label} onClick={toggleTheme}>
      <svg className={styles.sun} viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
      </svg>
      <svg className={styles.moon} viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
      </svg>
      <span className={styles.tip} aria-hidden>{label}</span>
    </button>
  );
}
