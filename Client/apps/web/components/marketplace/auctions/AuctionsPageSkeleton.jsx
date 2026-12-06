import Placeholder from '@bikia/ui/Placeholder';
import AuctionSkeletons from './AuctionSkeletons';
import styles from './auctions.module.css';
import sk from '@/components/shared/Skeletons.module.css';

function ToolbarSkeleton() {
  return (
    <div className={styles.toolbar} aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className={styles.fGroup}>
          <Placeholder className={sk.uFilterLabel} />
          <Placeholder className={sk.uField42} />
        </div>
      ))}
      <div className={styles.toolbarActions}>
        <Placeholder className={sk.uBtn44} />
        <Placeholder className={sk.uReset} />
      </div>
    </div>
  );
}

export default function AuctionsPageSkeleton() {
  return (
    <main className={styles.page} aria-hidden="true">
      <header className={styles.head}>
        <div>
          <Placeholder className={sk.uPageTitle} />
          <Placeholder className={sk.uPageSub} />
        </div>
        <Placeholder className={sk.uBtn54} />
      </header>

      <ToolbarSkeleton />

      <section className={styles.section}>
        <div className={styles.sectionTitle}>
          <Placeholder className={sk.panelTitle} />
        </div>
        <AuctionSkeletons count={4} />
      </section>

      <section className={styles.section}>
        <div className={styles.sectionTitle}>
          <Placeholder className={sk.panelTitle} />
        </div>
        <AuctionSkeletons count={4} />
      </section>
    </main>
  );
}
