import Placeholder from '@bikia/ui/Placeholder';
import styles from './listings.module.css';

export default function ListingSkeletons({ count = 6 }) {
  return (
    <ul className={styles.grid} aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <li key={index} className={styles.card}>
          <div className={styles.cardContent}>
            <Placeholder className={styles.skImage} />
            <div className={styles.cardBody}>
              <Placeholder className={styles.skCat} />
              <Placeholder className={styles.skTitle} />
              <Placeholder className={styles.skLine} />
              <Placeholder className={styles.skLineShort} />
              <Placeholder className={styles.skPrice} />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
