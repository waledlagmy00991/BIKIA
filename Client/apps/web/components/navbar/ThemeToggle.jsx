'use client';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { runThemeTransition } from '@/lib/theme/transition';
import FlairButton from '@bikia/ui/FlairButton';
import styles from './Navbar.module.css';

export default function ThemeToggle() {
  const { theme, toggleTheme, t } = usePreferences();
  const label = theme === 'light' ? t('nav.themeToDark') : t('nav.themeToLight');

  return (
    <FlairButton type="button" className={`${styles.bubble} ${styles.themeBtn}`} aria-label={label} onClick={(event) => runThemeTransition(toggleTheme, event)}>
      <svg className={styles.sun} viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
      </svg>
      <svg className={styles.moon} viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
      </svg>
      <span className={styles.tip} aria-hidden>
        {label}
      </span>
    </FlairButton>
  );
}
