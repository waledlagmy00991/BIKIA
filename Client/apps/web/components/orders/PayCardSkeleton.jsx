import Placeholder from '@bikia/ui/Placeholder';
import sk from '@/components/shared/Skeletons.module.css';
import styles from './orders.module.css';

export default function PayCardSkeleton() {
  return (
    <article className={styles.payCard} aria-hidden="true">
      <Placeholder className={sk.uTitle} />
      <dl className={styles.facts}>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i}>
            <dt>
              <Placeholder className={sk.uFactLabel} />
            </dt>
            <dd>
              <Placeholder className={sk.uFactValue} />
            </dd>
          </div>
        ))}
      </dl>
      <Placeholder className={sk.uBtn} />
    </article>
  );
}
