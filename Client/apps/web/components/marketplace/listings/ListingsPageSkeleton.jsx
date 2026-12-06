import Placeholder from '@bikia/ui/Placeholder';
import ListingSkeletons from './ListingSkeletons';
import styles from './listings.module.css';
import filterStyles from './filter-search/filter.module.css';
import sk from '@/components/shared/Skeletons.module.css';

export default function ListingsPageSkeleton() {
  return (
    <main className={`${styles.page} ${styles.pageFlush}`} aria-hidden="true">
      <div className={styles.layout}>
        <input type="checkbox" id="filters-toggle" className={filterStyles.toggleInput} />
        <header className={styles.head}>
          <Placeholder className={sk.uPageTitle} />
          <Placeholder className={sk.uPageSub} />
          <div className={filterStyles.searchRow}>
            <div className={filterStyles.search}>
              <Placeholder className={sk.uSearchPill} />
            </div>
            <Placeholder className={sk.uBtn44} />
            <Placeholder className={sk.uBtn54} />
          </div>
        </header>

        <aside className={filterStyles.sidebar}>
          <div className={filterStyles.filterCollapse}>
            <div className={filterStyles.sidePanel}>
              <div className={filterStyles.panelHeading}>
                <Placeholder className={sk.uFilterLabel} />
              </div>
              <div className={filterStyles.filters}>
                <div className={filterStyles.fGroup}>
                  <Placeholder className={sk.uFilterLabel} />
                  <Placeholder className={sk.uField42} />
                </div>
                <div className={filterStyles.fGroup}>
                  <Placeholder className={sk.uFilterLabel} />
                  <div className={sk.uPills}>
                    <Placeholder className={sk.uPill} />
                    <Placeholder className={sk.uPill} />
                    <Placeholder className={sk.uPill} />
                  </div>
                </div>
                <div className={filterStyles.fGroup}>
                  <Placeholder className={sk.uFilterLabel} />
                  <Placeholder className={sk.uField42} />
                </div>
                <div className={filterStyles.fGroup}>
                  <Placeholder className={sk.uFilterLabel} />
                  <Placeholder className={sk.uField42} />
                </div>
                <div className={filterStyles.fGroup}>
                  <Placeholder className={sk.uFilterLabel} />
                  <Placeholder className={sk.uField42} />
                  <Placeholder className={sk.uField42} />
                </div>
                <div className={filterStyles.fGroup}>
                  <Placeholder className={sk.uFilterLabel} />
                  <Placeholder className={sk.uField42} />
                </div>
                <div className={filterStyles.fActions}>
                  <Placeholder className={sk.uApply} />
                  <Placeholder className={sk.uReset} />
                </div>
              </div>
            </div>
          </div>
        </aside>

        <div className={styles.results}>
          <ListingSkeletons count={8} />
        </div>
      </div>
    </main>
  );
}
