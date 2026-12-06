'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getPublicProfile } from '@/api/users';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import ActivityHeatmap from './ActivityHeatmap';
import {
  AboutSection,
  fmtDate,
  fmtMoney,
  initials,
  ListingsAndAuctionsFeed,
  PROFILE_COPY,
  RecentPurchasesFeed,
  StatStrip,
} from './ProfileFeedSections';
import s from './ProfileClient.module.css';
import { ProfileSkeleton } from '@/components/shared/Skeletons';

export default function MemberProfileClient({ userId }) {
  const { t, lang } = usePreferences();
  const isAr = lang === 'ar';
  const locale = isAr ? 'ar-EG' : 'en-US';
  const pc = PROFILE_COPY[isAr ? 'ar' : 'en'];

  const [state, setState] = useState({ status: 'loading', profile: null });
  const [activeTab, setActiveTab] = useState('feed');
  const [feedFilter, setFeedFilter] = useState('all');

  useEffect(() => {
    let live = true;
    getPublicProfile(userId)
      .then((res) => {
        if (live) setState({ status: 'done', profile: res?.data?.profile ?? null });
      })
      .catch(() => {
        if (live) setState({ status: 'error', profile: null });
      });
    return () => {
      live = false;
    };
  }, [userId]);

  if (state.status === 'loading') {
    return (
      <div className={s.pageWrap}>
        <ProfileSkeleton />
      </div>
    );
  }
  if (state.status === 'error' || !state.profile) {
    return (
      <div className={s.pageWrap}>
        <p className={s.muted}>{t('prof.notFound')}</p>
        <Link href="/dashboard?section=profile" className={s.backLink}>
          {t('prof.backToTeam')}
        </Link>
      </div>
    );
  }

  const p = state.profile;
  const roles = Array.isArray(p.roles) ? p.roles : [];
  const isOwner = roles.includes('OWNER');
  const isSellerOrOwner = isOwner || roles.includes('SELLER') || roles.includes('ADMIN');
  const isBuyer = roles.includes('BUYER');
  const stats = p.stats ?? {};
  const listings = p.listings ?? [];
  const auctions = p.auctions ?? [];
  const recentPurchases = p.recentPurchases ?? [];
  const teamMembers = p.teamMembers ?? [];
  const heatmap = p.activityHeatmap ?? [];
  const interests = String(p.interests ?? '')
    .split(/[،,]/)
    .map((i) => i.trim())
    .filter(Boolean);

  const statItems = isSellerOrOwner
    ? [
        { label: pc.publishedListings, value: Number(stats.listingsCount ?? p.listingsCount ?? 0).toLocaleString(locale) },
        { label: pc.activeAuctions, value: Number(stats.auctionsCount ?? 0).toLocaleString(locale) },
        { label: pc.revenueEgp, value: `${fmtMoney(stats.totalRevenue, lang)} ${pc.egp}`, accent: true },
      ]
    : [
        { label: pc.purchasesLabel, value: Number(stats.purchasesCount ?? 0).toLocaleString(locale) },
        { label: pc.bidsLabel, value: Number(stats.bidsCount ?? 0).toLocaleString(locale) },
        { label: pc.totalSpent, value: `${fmtMoney(stats.totalSpent, lang)} ${pc.egp}`, accent: true },
      ];

  const showPurchasesTab = isBuyer || recentPurchases.length > 0;

  return (
    <div className={s.pageWrap}>
      <article className={s.profileCard}>
        <div className={s.cover} />

        <div className={s.headerBlock}>
          <div className={s.avatarActionRow}>
            <div className={s.heroAvatarWrap}>
              <span className={s.profileAvatar}>
                {p.avatarUrl ? <img src={p.avatarUrl} alt="" /> : initials(p.name)}
                <span className={s.onlineDot} aria-hidden="true" />
              </span>
            </div>

            <div className={s.headerActions}>
              {p.companyId && (
                <Link href={`/companies/${p.companyId}`} className={s.secondaryBtn}>
                  {p.companyName || pc.companyDetailsTitle}
                </Link>
              )}
              <Link href="/dashboard?section=profile" className={s.primaryBtn}>
                {t('prof.backToTeam')}
              </Link>
            </div>
          </div>

          <div className={s.identityRow}>
            <h1 className={s.name}>{p.name}</h1>
            {p.companyVerified && <span className={s.verifiedPill}>✓ {pc.verified}</span>}
            {roles.map((r) => (
              <span key={r} className={s.rolePill}>
                {String(r)}
              </span>
            ))}
          </div>

          <div className={s.metaLine}>
            {p.companyName && p.companyId && (
              <Link href={`/companies/${p.companyId}`} className={s.companyInlineLink}>
                {p.companyName}
              </Link>
            )}
            {p.companyLocation && (
              <>
                <span className={s.metaDot}>•</span>
                <span>{p.companyLocation}</span>
              </>
            )}
            {p.createdAt && (
              <>
                <span className={s.metaDot}>•</span>
                <span>
                  {pc.memberSince} {fmtDate(p.createdAt, lang)}
                </span>
              </>
            )}
          </div>

          {p.bio && <p className={s.bioText}>{p.bio}</p>}
        </div>

        <StatStrip items={statItems} />

        <div className={s.tabContent} style={{ paddingBottom: 0 }}>
          <ActivityHeatmap data={heatmap} lang={lang} />
        </div>

        <div className={s.tabsBar}>
          <div className={s.tabsList} role="tablist">
            <button type="button" role="tab" aria-selected={activeTab === 'feed'} className={`${s.tabBtn} ${activeTab === 'feed' ? s.tabBtnActive : ''}`} onClick={() => setActiveTab('feed')}>
              <span>{pc.listingsAndAuctions}</span>
              <span className={s.tabCount}>{listings.length + auctions.length}</span>
            </button>

            {showPurchasesTab && (
              <button type="button" role="tab" aria-selected={activeTab === 'purchases'} className={`${s.tabBtn} ${activeTab === 'purchases' ? s.tabBtnActive : ''}`} onClick={() => setActiveTab('purchases')}>
                <span>{pc.recentPurchases}</span>
                <span className={s.tabCount}>{recentPurchases.length}</span>
              </button>
            )}

            <button type="button" role="tab" aria-selected={activeTab === 'about'} className={`${s.tabBtn} ${activeTab === 'about' ? s.tabBtnActive : ''}`} onClick={() => setActiveTab('about')}>
              <span>{pc.about}</span>
            </button>
          </div>

          {activeTab === 'feed' && (
            <div className={s.subFilterList}>
              {[
                { id: 'all', label: pc.all },
                { id: 'listings', label: pc.listings },
                { id: 'auctions', label: pc.auctions },
              ].map((f) => (
                <button key={f.id} type="button" className={`${s.subFilterBtn} ${feedFilter === f.id ? s.subFilterBtnActive : ''}`} onClick={() => setFeedFilter(f.id)}>
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={s.tabContent}>
          {activeTab === 'feed' && (
            <ListingsAndAuctionsFeed listings={listings} auctions={auctions} filter={feedFilter} lang={lang} />
          )}

          {activeTab === 'purchases' && <RecentPurchasesFeed purchases={recentPurchases} lang={lang} />}

          {activeTab === 'about' && (
            <AboutSection bio={p.bio} interests={interests} stats={stats} teamMembers={teamMembers} showProfit={isOwner || isSellerOrOwner} showTeam={teamMembers.length > 0} currentUserId={p.id} lang={lang} />
          )}
        </div>
      </article>
    </div>
  );
}
