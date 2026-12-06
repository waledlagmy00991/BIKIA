'use client';

function Skel({ className = '', style }) {
  return <span className={`role-skel ${className}`} style={style} aria-hidden="true" />;
}

function OrderCardSkeleton() {
  return (
    <div className="role-skelCard">
      <Skel className="role-skelThumb" />
      <div className="role-skelBody">
        <Skel className="role-skelLine role-skelW70" />
        <Skel className="role-skelLine role-skelW45" />
        <Skel className="role-skelLine role-skelW90" />
      </div>
      <div className="role-skelSide">
        <Skel className="role-skelPill" />
        <Skel className="role-skelBtn" />
        <Skel className="role-skelBtn role-skelBtnGhost" />
      </div>
    </div>
  );
}

export function RoleOrdersSkeleton({ sections = 2, cardsPerSection = 2 }) {
  return (
    <div className="role-skelOrders" aria-hidden="true">
      <div className="role-skelToolbar">
        <Skel className="role-skelInput" />
        <Skel className="role-skelSelect" />
        <Skel className="role-skelSelect" />
      </div>
      {Array.from({ length: sections }).map((_, sectionIndex) => (
        <section key={sectionIndex} className="role-skelSection">
          <div className="role-skelSectionHead">
            <Skel className="role-skelLine role-skelW35" style={{ height: 16 }} />
            <Skel className="role-skelPill" />
          </div>
          <div className="role-skelList">
            {Array.from({ length: cardsPerSection }).map((_, cardIndex) => (
              <OrderCardSkeleton key={cardIndex} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export function RoleWalletSkeleton() {
  return (
    <div className="role-skelWallet" aria-hidden="true">
      <div className="role-skelMetrics">
        <Skel className="role-skelMetric" />
        <Skel className="role-skelMetric" />
      </div>
      <div className="role-skelSectionHead">
        <Skel className="role-skelLine role-skelW35" style={{ height: 16 }} />
      </div>
      <div className="role-skelList">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="role-skelRow">
            <Skel className="role-skelAvatar" />
            <div className="role-skelBody">
              <Skel className="role-skelLine role-skelW70" />
              <Skel className="role-skelLine role-skelW45" />
            </div>
            <Skel className="role-skelLine role-skelW35" style={{ height: 16 }} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function RoleItemsSkeleton({ count = 5 }) {
  return (
    <div className="role-skelList" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <OrderCardSkeleton key={index} />
      ))}
    </div>
  );
}
