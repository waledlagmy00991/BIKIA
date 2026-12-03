import Link from 'next/link';
import { auctionState, filterAuctions, isActive } from '@bikia/catalog/auctions';
import { listAuctions } from '@/lib/auctions/backend';
import AuctionCard from './AuctionCard';
import styles from './auctions.module.css';

const SECTIONS = [
  { key: 'live', match: isActive },
  { key: 'upcoming', match: (state) => state === 'upcoming' },
  { key: 'ended', match: (state) => state === 'ended' },
];

function formatEndsOn(formatter, value, fallback) {
  const parsed = Date.parse(value ?? '');
  return Number.isFinite(parsed) ? formatter.format(parsed) : fallback;
}

export default async function AuctionResults({ filters, t, lang, filtered, viewer = {} }) {
  const now = Date.now();
  const all = (await listAuctions(now)).filter((auction) => {
    if (viewer.companyId && auction.sellerCompanyId && String(auction.sellerCompanyId) === viewer.companyId) return false;
    if (viewer.userId && auction.creatorId && String(auction.creatorId) === viewer.userId) return false;
    return true;
  });
  const visible = filterAuctions(all, filters, now);
  const endsOn = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  if (!visible.length) {
    return (
      <div className={styles.empty} role="status">
        <h2>{t(filtered ? 'auc.emptyMatch' : 'auctions.empty')}</h2>
        <p>{t(filtered ? 'auc.emptyMatchText' : 'auctions.emptyText')}</p>
        {filtered && (
          <Link href="/auctions" className={styles.clear}>
            {t('auc.clear')}
          </Link>
        )}
      </div>
    );
  }

  return SECTIONS.map(({ key, match }) => {
    const items = visible.filter((auction) => match(auctionState(auction, now)));
    if (!items.length) return null;
    return (
      <section key={key} className={styles.section}>
        <h2 className={styles.sectionTitle}>
          {t(`auc.section.${key}`)}
          <span>{items.length}</span>
        </h2>
        <ul className={styles.grid}>
          {items.map((auction) => {
            const state = auctionState(auction, now);
            const endLabel = formatEndsOn(endsOn, auction.endAt, t(`auc.state.${state}`));
            return (
              <li key={auction.id}>
                <AuctionCard auction={auction} state={state} endsOn={endLabel} />
              </li>
            );
          })}
        </ul>
      </section>
    );
  });
}
