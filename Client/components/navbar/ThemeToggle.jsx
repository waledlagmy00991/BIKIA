'use client';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import FlairButton from '@/components/ui/FlairButton';
import styles from './Navbar.module.css';

export default function ThemeToggle() {
  const { theme, toggleTheme, t } = usePreferences();
  const label = theme === 'light' ? t('nav.themeToDark') : t('nav.themeToLight');

  const flip = (e) => {
    const plain =
      typeof document.startViewTransition !== 'function' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (plain) { toggleTheme(); return; }

    // the circle starts at the pointer, or at the button itself when it was reached from the keyboard
    const box = e.currentTarget.getBoundingClientRect();
    const x = e.clientX || box.left + box.width / 2;
    const y = e.clientY || box.top + box.height / 2;
    // radius that reaches the farthest corner, so the light ends up covering the whole screen
    const reach = Math.max(
      Math.hypot(x, y), Math.hypot(innerWidth - x, y),
      Math.hypot(x, innerHeight - y), Math.hypot(innerWidth - x, innerHeight - y),
    );

    document.startViewTransition(toggleTheme).ready
      .then(() => document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
        { duration: 700, easing: 'cubic-bezier(.22, .61, .36, 1)', pseudoElement: '::view-transition-new(root)' },
      ))
      .catch(() => {}); // pressing again mid-transition cancels the first one: nothing left to animate
  };

  return (
    <FlairButton type="button" className={`${styles.bubble} ${styles.themeBtn}`} aria-label={label} onClick={flip}>
      <svg className={styles.sun} viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
      </svg>
      <svg className={styles.moon} viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
      </svg>
      <span className={styles.tip} aria-hidden>{label}</span>
    </FlairButton>
  );
}
