'use client';

import Link from 'next/link';
import s from './ProfileClient.module.css';

export const initials = (name) =>
  String(name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase() || 'BI';

export const fmtDate = (iso, lang) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

export const fmtMoney = (val, lang) => {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US', {
    maximumFractionDigits: 2,
  });
};

export const PROFILE_COPY = {
  en: {
    listingsAndAuctions: 'Listings & Auctions',
    recentPurchases: 'Recent Purchases',
    about: 'About',
    editProfile: 'Edit Profile',
    all: 'All',
    listings: 'Listings',
    auctions: 'Auctions',
    listingTag: 'Listing',
    auctionTag: 'Auction',
    purchaseTag: 'Purchased',
    publishedListings: 'Listings',
    activeAuctions: 'Auctions',
    revenueEgp: 'Company Revenue',
    purchasesLabel: 'Recent Purchases',
    totalSpent: 'Total Spent',
    teamMembersLabel: 'Team Members',
    bidsLabel: 'Bids Placed',
    noActivityItems: 'No listings or auctions to display yet.',
    noPurchases: 'No recent purchases recorded yet.',
    profitTitle: 'Profit & Revenue Overview',
    totalRevenue: 'Total Revenue (Escrow + Completed)',
    realizedProfit: 'Completed Revenue',
    completedDeals: 'Completed Deals',
    teamTitle: 'Company Team & Roles',
    teamEmpty: 'No active team members found.',
    viewProfile: 'View Profile',
    interestsTitle: 'Materials & Specialties',
    aboutBioTitle: 'Overview',
    companyDetailsTitle: 'Company Details',
    location: 'Location',
    verified: 'Verified Company',
    pending: 'Pending Verification',
    memberSince: 'Joined',
    currentBid: 'Highest bid',
    startingAt: 'Starts at',
    qty: 'Qty',
    egp: 'BAME',
    listingsCountSuffix: 'listings',
  },
  ar: {
    listingsAndAuctions: 'الإعلانات والمزادات',
    recentPurchases: 'المشتريات الأخيرة',
    about: 'عن الحساب',
    editProfile: 'تعديل الملف',
    all: 'الكل',
    listings: 'الإعلانات',
    auctions: 'المزادات',
    listingTag: 'إعلان',
    auctionTag: 'مزاد',
    purchaseTag: 'تم الشراء',
    publishedListings: 'الإعلانات',
    activeAuctions: 'المزادات',
    revenueEgp: 'أرباح الشركة',
    purchasesLabel: 'المشتريات الأخيرة',
    totalSpent: 'إجمالي المشتريات',
    teamMembersLabel: 'أعضاء الفريق',
    bidsLabel: 'المزايدات',
    noActivityItems: 'لا توجد إعلانات أو مزادات حتى الآن.',
    noPurchases: 'لا توجد مشتريات مسجلة مؤخراً.',
    profitTitle: 'ملخص الأرباح والعوائد',
    totalRevenue: 'إجمالي العوائد (الضمان + المكتملة)',
    realizedProfit: 'الأرباح المحققة (المكتملة)',
    completedDeals: 'الصفقات المكتملة',
    teamTitle: 'فريق الشركة والأدوار',
    teamEmpty: 'لا يوجد أعضاء فريق نشطون حالياً.',
    viewProfile: 'عرض الملف',
    interestsTitle: 'الخامات والاهتمامات',
    aboutBioTitle: 'نبذة تعريفية',
    companyDetailsTitle: 'بيانات الشركة',
    location: 'الموقع',
    verified: 'شركة موثّقة',
    pending: 'قيد التوثيق',
    memberSince: 'انضم في',
    currentBid: 'أعلى مزايدة',
    startingAt: 'يبدأ من',
    qty: 'الكمية',
    egp: 'BAME',
    listingsCountSuffix: 'إعلان',
  },
};

export function StatStrip({ items }) {
  return (
    <div className={s.statStrip}>
      {items.map((item) => (
        <div key={item.label} className={s.statCell}>
          <span className={s.statLabel}>{item.label}</span>
          <strong className={`${s.statValue} ${item.accent ? s.statAccent : ''}`}>
            {item.value}
          </strong>
        </div>
      ))}
    </div>
  );
}

export function ListingsAndAuctionsFeed({ listings = [], auctions = [], filter = 'all', lang = 'en' }) {
  const c = PROFILE_COPY[lang === 'ar' ? 'ar' : 'en'];

  const merged = [];
  if (filter === 'all' || filter === 'listings') {
    for (const l of listings) {
      merged.push({
        kind: 'listing',
        key: `l-${l.id}`,
        href: `/listings/${l.id}`,
        title: l.title,
        description: l.description || l.categoryName || '',
        date: l.createdAt,
        status: l.status,
        priceText: `${fmtMoney(l.price, lang)} ${c.egp}${l.unit ? ` / ${l.unit}` : ''}`,
        qtyText: l.quantity ? `${c.qty}: ${l.quantity} ${l.unit || ''}` : null,
        image: l.image,
      });
    }
  }
  if (filter === 'all' || filter === 'auctions') {
    for (const a of auctions) {
      const bidAmount = a.highestBid ?? a.startingPrice;
      const bidLabel = a.highestBid ? c.currentBid : c.startingAt;
      merged.push({
        kind: 'auction',
        key: `a-${a.id}`,
        href: `/auctions/${a.id}`,
        title: a.title,
        description: `${bidLabel}: ${fmtMoney(bidAmount, lang)} ${c.egp}`,
        date: a.endsAt || a.createdAt,
        status: a.status,
        priceText: `${fmtMoney(bidAmount, lang)} ${c.egp}`,
        qtyText: a.quantity ? `${c.qty}: ${a.quantity} ${a.unit || ''}` : null,
        image: a.image,
      });
    }
  }

  merged.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

  if (merged.length === 0) {
    return <div className={s.emptyState}>{c.noActivityItems}</div>;
  }

  return (
    <div className={s.feedList}>
      {merged.map((item) => (
        <Link key={item.key} href={item.href} className={s.feedCard}>
          <div className={s.feedMain}>
            <div className={s.feedTop}>
              <h4 className={s.feedTitle}>{item.title}</h4>
              <span className={s.feedDate}>{fmtDate(item.date, lang)}</span>
            </div>
            {item.description && <p className={s.feedDesc}>{item.description}</p>}
            <div className={s.feedMeta}>
              <span className={`${s.statusTag} ${item.kind === 'auction' ? s.statusTagAccent : ''}`}>
                {item.kind === 'auction' ? c.auctionTag : c.listingTag} · {item.status}
              </span>
              <span className={s.feedPrice}>{item.priceText}</span>
              {item.qtyText && <span>{item.qtyText}</span>}
            </div>
          </div>
          <span className={s.feedThumb}>
            {item.image ? <img src={item.image} alt="" /> : item.kind === 'auction' ? '🔨' : '📦'}
          </span>
        </Link>
      ))}
    </div>
  );
}

export function RecentPurchasesFeed({ purchases = [], lang = 'en' }) {
  const c = PROFILE_COPY[lang === 'ar' ? 'ar' : 'en'];
  if (!purchases.length) {
    return <div className={s.emptyState}>{c.noPurchases}</div>;
  }

  return (
    <div className={s.feedList}>
      {purchases.map((p) => (
        <Link key={p.id} href={`/listings/${p.listingId}`} className={s.feedCard}>
          <div className={s.feedMain}>
            <div className={s.feedTop}>
              <h4 className={s.feedTitle}>{p.title}</h4>
              <span className={s.feedDate}>{fmtDate(p.createdAt, lang)}</span>
            </div>
            <div className={s.feedMeta}>
              <span className={`${s.statusTag} ${s.statusTagAccent}`}>
                {c.purchaseTag} · {p.status}
              </span>
              <span className={s.feedPrice}>
                {fmtMoney(p.amount, lang)} {c.egp}
              </span>
              {p.quantity && (
                <span>
                  {c.qty}: {p.quantity} {p.unit || ''}
                </span>
              )}
            </div>
          </div>
          <span className={s.feedThumb}>
            {p.image ? <img src={p.image} alt="" /> : '🛒'}
          </span>
        </Link>
      ))}
    </div>
  );
}

export function AboutSection({
  bio,
  interests = [],
  company,
  stats,
  teamMembers = [],
  showProfit = false,
  showTeam = false,
  currentUserId,
  lang = 'en',
}) {
  const c = PROFILE_COPY[lang === 'ar' ? 'ar' : 'en'];

  return (
    <div className={s.aboutGrid}>
      {showProfit && (
        <section className={s.aboutSection}>
          <h4 className={s.sectionHeading}>{c.profitTitle}</h4>
          <div className={s.profitGrid}>
            <div className={s.profitBox}>
              <span className={s.profitLabel}>{c.totalRevenue}</span>
              <strong className={`${s.profitVal} ${s.profitValAccent}`}>
                {fmtMoney(stats?.totalRevenue, lang)} {c.egp}
              </strong>
            </div>
            <div className={s.profitBox}>
              <span className={s.profitLabel}>{c.realizedProfit}</span>
              <strong className={s.profitVal}>
                {fmtMoney(stats?.completedRevenue, lang)} {c.egp}
              </strong>
            </div>
            <div className={s.profitBox}>
              <span className={s.profitLabel}>{c.completedDeals}</span>
              <strong className={s.profitVal}>
                {Number(stats?.completedSalesCount ?? 0).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US')}
              </strong>
            </div>
          </div>
        </section>
      )}

      {showTeam && (
        <section className={s.aboutSection}>
          <h4 className={s.sectionHeading}>
            <span>{c.teamTitle}</span>
            <span className={s.tabCount}>{teamMembers.length}</span>
          </h4>
          {teamMembers.length === 0 ? (
            <p className={s.muted}>{c.teamEmpty}</p>
          ) : (
            <div className={s.teamGrid}>
              {teamMembers.map((m) => {
                const mRoles = Array.isArray(m.roles) ? m.roles : [];
                const isSelf = currentUserId && m.id === currentUserId;
                return (
                  <Link key={m.id} href={`/members/${m.id}`} className={s.teamCard}>
                    <div className={s.teamLeft}>
                      <span className={s.teamAvatar}>
                        {m.avatarUrl ? <img src={m.avatarUrl} alt="" /> : initials(m.name || m.email)}
                      </span>
                      <div className={s.teamMeta}>
                        <span className={s.teamName}>
                          {m.name || m.email} {isSelf ? (lang === 'ar' ? '(أنت)' : '(You)') : ''}
                        </span>
                        <div className={s.teamRoles}>
                          {mRoles.map((r) => (
                            <span key={r} className={`${s.teamRoleBadge} ${r === 'OWNER' ? s.teamOwnerBadge : ''}`}>
                              {r}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                    <span className={s.muted}>
                      {m.listingsCount ?? 0} {c.listingsCountSuffix}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      )}

      {(bio || company?.description) && (
        <section className={s.aboutSection}>
          <h4 className={s.sectionHeading}>{c.aboutBioTitle}</h4>
          <p className={s.bioText} style={{ margin: 0 }}>
            {bio || company?.description}
          </p>
        </section>
      )}

      {interests.length > 0 && (
        <section className={s.aboutSection}>
          <h4 className={s.sectionHeading}>{c.interestsTitle}</h4>
          <div className={s.interestChips}>
            {interests.map((item) => (
              <span key={item} className={s.interestChip}>
                {item}
              </span>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
