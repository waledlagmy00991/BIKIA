import Placeholder from '@bikia/ui/Placeholder';
import styles from './auctions.module.css';

export default function AuctionSkeletons({ count = 6 }) {
  return (
    <ul className={styles.grid} aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <li key={index}>
          <article className={styles.card}>
            <Placeholder className={styles.skMedia} />
            <div className={styles.body}>
              <Placeholder className={styles.skCat} />
              <Placeholder className={styles.skTitle} />
              <Placeholder className={styles.skLine} />
              <Placeholder className={styles.skPrice} />
              <Placeholder className={styles.skTimer} />
            </div>
          </article>
        </li>
      ))}
    </ul>
  );
}
