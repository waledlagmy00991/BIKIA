import Placeholder from '@bikia/ui/Placeholder';
import a from './AuctionDetails.module.css';
import shared from '../auctions.module.css';
import sk from '@/components/shared/Skeletons.module.css';

export default function AuctionDetailSkeleton() {
  return (
    <main className={shared.page} aria-hidden="true">
      <Placeholder className={sk.uBack} />
      <article className={a.detailCard}>
        <div className={a.detailMedia}>
          <Placeholder className={sk.uFill} />
        </div>

        <div className={a.detailBody}>
          <Placeholder className={sk.uCat} />
          <Placeholder className={sk.uTitleLg} />
          <Placeholder className={sk.uMeta} />

          <div className={a.detailPrice}>
            <Placeholder className={sk.uPriceLbl} />
            <Placeholder className={sk.uPriceVal} />
            <Placeholder className={sk.uMeta} />
            <Placeholder className={sk.uMeta} />
          </div>

          <Placeholder className={sk.uTimer} />

          <div className={sk.uFacts}>
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className={sk.uFact}>
                <Placeholder className={sk.uFactLabel} />
                <Placeholder className={sk.uFactValue} />
              </div>
            ))}
          </div>

          <Placeholder className={sk.uSectionTitle} />
          <Placeholder className={sk.uSectionLine} />
          <Placeholder className={sk.uSectionLineShort} />

          <div className={sk.uBtnRow}>
            <Placeholder className={sk.uBtnFlex} />
            <Placeholder className={sk.uBtnFlex} />
          </div>
        </div>
      </article>
    </main>
  );
}
