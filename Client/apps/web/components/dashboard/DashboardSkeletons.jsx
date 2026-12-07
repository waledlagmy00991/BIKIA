export function SkeletonCards({ count = 4, grid = false }) {
  return (
    <ul className={`db-skelGrid${grid ? ' db-skelGridCols' : ''}`} aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <li key={index} className={grid ? '' : 'db-skelCard'}>
          {grid ? (
            <>
              <span className="db-skel db-skelMedia" />
              <span className="db-skel db-skelLine db-skelLineW90" />
              <span className="db-skel db-skelLine db-skelLineW45" />
            </>
          ) : (
            <>
              <span className="db-skel db-skelThumb" />
              <span>
                <span className="db-skel db-skelLine db-skelLineW70" />
                <span className="db-skel db-skelLine db-skelLineW45" />
              </span>
              <span className="db-skel db-skelLine db-skelLineW64" />
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

export function SkeletonStatGrid({ count = 8 }) {
  return (
    <section className="db-statGrid" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="db-skel db-skelStatCard">
          <span className="db-skel db-skelStatHead">
            <span className="db-skel db-skelStatIcon" />
            <span className="db-skel db-skelLine db-skelLineW90" />
          </span>
          <span className="db-skel db-skelLine db-skelStatValue" />
          <span className="db-skel db-skelSpark" />
        </div>
      ))}
    </section>
  );
}

export function SkeletonTiles({ count = 6 }) {
  return (
    <section className="db-section" aria-hidden="true">
      <div className="db-sectionHead">
        <span className="db-skel db-skelLine db-skelSkelTitle" />
        <span className="db-skel db-skelLine db-skelLineW45" />
      </div>
      <ul className="db-tiles">
        {Array.from({ length: count }).map((_, index) => (
          <li key={index} className="db-tile">
            <span className="db-skel db-skelTileIcon" />
            <span className="db-skel db-skelLine db-skelLineW45" />
            <span className="db-skel db-skelLine db-skelTileValue" />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SkeletonChartPanel() {
  return (
    <section className="db-section" aria-hidden="true">
      <div className="db-sectionHead">
        <span className="db-skel db-skelLine db-skelSkelTitle" />
        <span className="db-skel db-skelLine db-skelLineW45" />
      </div>
      <div className="db-skel db-skelChart" />
    </section>
  );
}

export function SkeletonActivityList({ count = 5 }) {
  return (
    <section className="db-section db-fill" aria-hidden="true">
      <div className="db-sectionHead">
        <span className="db-skel db-skelLine db-skelSkelTitle" />
        <span className="db-skel db-skelLine db-skelLineW45" />
      </div>
      <ul className="db-activityList">
        {Array.from({ length: count }).map((_, index) => (
          <li key={index} className="db-activity">
            <span className="db-skel db-skelActivityDot" />
            <span className="db-activityBody">
              <span className="db-skel db-skelLine db-skelLineW70" />
              <span className="db-skel db-skelLine db-skelLineW45" />
            </span>
            <span className="db-skel db-skelLine db-skelActivityTime" />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SkeletonRequestCards({ count = 3 }) {
  return (
    <section className="db-section db-fill" aria-hidden="true">
      <div className="db-sectionHead">
        <span className="db-skel db-skelLine db-skelSkelTitle" />
        <span className="db-skel db-skelLine db-skelLineW45" />
      </div>
      <ul className="db-requestList">
        {Array.from({ length: count }).map((_, index) => (
          <li key={index} className="db-request">
            <div className="db-requestTop">
              <span className="db-skel db-skelLine db-skelLineW90" />
              <span className="db-skel db-skelPill" />
            </div>
            <div className="db-requestFacts">
              <span className="db-skel db-skelLine db-skelLineW70" />
              <span className="db-skel db-skelLine db-skelLineW45" />
            </div>
            <div className="db-requestActions">
              <span className="db-skel db-skelBtn" />
              <span className="db-skel db-skelBtn" />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SkeletonOrdersBoard() {
  return (
    <div className="so-root" aria-hidden="true">
      <div className="so-tabs">
        {Array.from({ length: 3 }).map((_, index) => (
          <span key={index} className="db-skel db-skelTab" />
        ))}
      </div>
      <div className="so-toolbar">
        <span className="db-skel db-skelInput" />
        <span className="db-skel db-skelSelect" />
        <span className="db-skel db-skelSelect" />
      </div>
      <ul className="so-list">
        {Array.from({ length: 4 }).map((_, index) => (
          <li key={index} className="so-card">
            <span className="db-skel db-skelOrderThumb" />
            <div className="so-main">
              <div className="so-titleRow">
                <span className="db-skel db-skelLine db-skelLineW70" />
                <span className="db-skel db-skelPill" />
              </div>
              <span className="db-skel db-skelLine db-skelLineW90" />
              <span className="db-skel db-skelLine db-skelLineW45" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DashboardOverviewSkeleton() {
  return (
    <div className="db-root">
      <header className="db-header">
        <div className="db-titleRow">
          <span className="db-skel db-skelLine db-skelSkelTitle" />
        </div>
      </header>
      <SkeletonStatGrid />
      <SkeletonChartPanel />
      <SkeletonTiles />
      <div className="db-twoCol">
        <SkeletonActivityList />
        <SkeletonRequestCards />
      </div>
    </div>
  );
}
