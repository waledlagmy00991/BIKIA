import Link from 'next/link';
import styles from './filter.module.css';

export default function ActiveFilters({ activeFilters, label }) {
  return (
    <ul className={styles.activeRow} aria-label={label}>
      {activeFilters.map((c) => (
        <li key={c.label}>
          <Link href={c.href} className={styles.activeFilter}>
            {c.label}
            <span aria-hidden="true">×</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
