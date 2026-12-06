import Placeholder from '@bikia/ui/Placeholder';
import d from './ListingDetails.module.css';
import sk from '@/components/shared/Skeletons.module.css';

export default function ListingDetailSkeleton() {
  return (
    <main className={d.page} aria-hidden="true">
      <div className={d.wrap}>
        <Placeholder className={sk.uBack} />
      </div>

      <div className={d.gallery}>
        <div className={d.coverflowStage}>
          <Placeholder className={sk.uFill} />
        </div>
      </div>

      <div className={d.wrap}>
        <div className={d.layout}>
          <div className={d.infoCard}>
            <div className={sk.uStack}>
              <Placeholder className={sk.uCat} />
              <Placeholder className={sk.uTitle} />
              <Placeholder className={sk.uPriceVal} />
              <div className={sk.uBtnRow}>
                <Placeholder className={sk.uBtnFlex} />
                <Placeholder className={sk.uBtnFlex} />
              </div>
            </div>
          </div>

          <div className={d.detailsCard}>
            <div className={sk.uStackLg}>
              <Placeholder className={sk.uSectionTitle} />
              <Placeholder className={sk.uSectionLine} />
              <Placeholder className={sk.uSectionLineShort} />
              <Placeholder className={sk.uSectionTitle} />
              <Placeholder className={sk.uSectionLine} />
              <div className={sk.uFacts}>
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className={sk.uFact}>
                    <Placeholder className={sk.uFactLabel} />
                    <Placeholder className={sk.uFactValue} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
