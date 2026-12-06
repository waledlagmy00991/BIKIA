'use client';

export function SupStatGridSkeleton({ count = 10 }) {
  return (
    <div className="sup-skelStatGrid" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <span key={index} className="sup-skel sup-skelStat" />
      ))}
    </div>
  );
}

export function SupRowsSkeleton({ count = 6 }) {
  return (
    <ul className="sup-skelRows" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <li key={index} className="sup-skelRow">
          <span className="sup-skelBody">
            <span className="sup-skel sup-skelLine sup-skelW70" />
            <span className="sup-skel sup-skelLine sup-skelW50" />
          </span>
          <span className="sup-skel sup-skelPill" />
        </li>
      ))}
    </ul>
  );
}

export function SupInboxSkeleton({ count = 6 }) {
  return (
    <ul className="sup-inboxItems" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <li key={index} className="sup-skelRow" style={{ border: 'none', background: 'transparent' }}>
          <span className="sup-skel sup-skelAvatar" />
          <span className="sup-skelBody">
            <span className="sup-skel sup-skelLine sup-skelW90" />
            <span className="sup-skel sup-skelLine sup-skelW50" />
          </span>
          <span className="sup-skel sup-skelPill" />
        </li>
      ))}
    </ul>
  );
}

export function SupBubblesSkeleton({ count = 4 }) {
  return (
    <div className="sup-skelRows" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <span
          key={index}
          className={`sup-skel sup-skelBubble${index % 2 === 1 ? ' sup-skelBubbleEnd' : ''}`}
          style={{ width: `${55 + (index % 3) * 15}%` }}
        />
      ))}
    </div>
  );
}

export function SupDetailSkeleton() {
  return (
    <div className="sup-tk-detailBody" aria-hidden="true">
      <div className="sup-tk-head">
        <div className="sup-skelBody">
          <span className="sup-skel sup-skelLine sup-skelW70" />
          <span className="sup-skel sup-skelLine sup-skelW50" />
        </div>
        <span className="sup-skel sup-skelPill" />
      </div>
      <div className="sup-rv-metaGrid">
        {Array.from({ length: 6 }).map((_, index) => (
          <span key={index} className="sup-skel sup-skelLine" style={{ height: 34 }} />
        ))}
      </div>
      <div className="sup-rv-media">
        {Array.from({ length: 4 }).map((_, index) => (
          <span key={index} className="sup-skel" style={{ aspectRatio: '1' }} />
        ))}
      </div>
      <SupBubblesSkeleton count={3} />
    </div>
  );
}
