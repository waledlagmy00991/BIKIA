'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getCompanyProfile } from '@/api/users';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import ActivityHeatmap from './ActivityHeatmap';
import {
  AboutSection,
  fmtDate,
  fmtMoney,
  initials,
  ListingsAndAuctionsFeed,
  PROFILE_COPY,
  StatStrip,
} from './ProfileFeedSections';
import s from './ProfileClient.module.css';
import { ProfileSkeleton } from '@/components/shared/Skeletons';

const COPY = {
  en: {
    loading: 'Loading company profile...',
    notFound: 'Company profile not found.',
    backHome: 'Browse Listings',
    browseAuctions: 'Browse Auctions',
  },
  ar: {
    loading: 'جاري تحميل ملف الشركة...',
    notFound: 'ملف الشركة غير موجود.',
    backHome: 'تصفح الإعلانات',
    browseAuctions: 'تصفح المزادات',
  },
};

export default function CompanyProfileClient({ companyId }) {
  const { lang } = usePreferences();
  const isAr = lang === 'ar';
  const c = COPY[isAr ? 'ar' : 'en'];
  const pc = PROFILE_COPY[isAr ? 'ar' : 'en'];

  const [state, setState] = useState({ status: 'loading', company: null });
  const [activeTab, setActiveTab] = useState('feed');
  const [feedFilter, setFeedFilter] = useState('all');

  useEffect(() => {
    let live = true;
    getCompanyProfile(companyId)
      .then((res) => {
        if (live) setState({ status: 'done', company: res?.data?.company ?? null });
      })
      .catch(() => {
        if (live) setState({ status: 'error', company: null });
      });
    return () => {
      live = false;
    };
  }, [companyId]);

  if (state.status === 'loading') {
    return (
      <div className={s.pageWrap}>
        <ProfileSkeleton />
      </div>
    );
  }

  if (state.status === 'error' || !state.company) {
    return (
      <div className={s.pageWrap}>
        <p className={s.muted}>{c.notFound}</p>
        <Link href="/listings" className={s.backLink}>
          {c.backHome}
        </Link>
      </div>
    );
  }

  const company = state.company;
  const verified = String(company.verificationStatus ?? '').toUpperCase() === 'VERIFIED';
  const address = [company.street, company.city, company.country].filter(Boolean).join(', ');
  const listings = company.listings ?? [];
  const auctions = company.auctions ?? [];
  const teamMembers = company.teamMembers ?? [];
  const heatmap = company.activityHeatmap ?? [];

  const statItems = [
    { label: pc.publishedListings, value: Number(company.listingsCount ?? 0).toLocaleString(isAr ? 'ar-EG' : 'en-US') },
    { label: pc.activeAuctions, value: Number(company.auctionsCount ?? 0).toLocaleString(isAr ? 'ar-EG' : 'en-US') },
    { label: pc.revenueEgp, value: `${fmtMoney(company.totalRevenue, lang)} ${pc.egp}`, accent: true },
  ];

  return (
    <div className={s.pageWrap}>
      <article className={s.profileCard}>
        <div className={s.cover} />

        <div className={s.headerBlock}>
          <div className={s.avatarActionRow}>
            <div className={s.heroAvatarWrap}>
              <span className={s.profileAvatar}>{initials(company.name)}</span>
            </div>

            <div className={s.headerActions}>
              <Link href="/auctions" className={s.secondaryBtn}>
                {c.browseAuctions}
              </Link>
              <Link href="/listings" className={s.primaryBtn}>
                {c.backHome}
              </Link>
            </div>
          </div>

          <div className={s.identityRow}>
            <h1 className={s.name}>{company.name}</h1>
            <span className={verified ? s.verifiedPill : s.pendingPill}>
              {verified ? `✓ ${pc.verified}` : pc.pending}
            </span>
          </div>

          <div className={s.metaLine}>
            {address && <span>{address}</span>}
            {company.createdAt && (
              <>
                {address && <span className={s.metaDot}>•</span>}
                <span>
                  {pc.memberSince} {fmtDate(company.createdAt, lang)}
                </span>
              </>
            )}
            <span className={s.metaDot}>•</span>
            <span>
              {Number(company.membersCount ?? 0).toLocaleString(isAr ? 'ar-EG' : 'en-US')} {pc.teamMembersLabel}
            </span>
          </div>

          {company.description && <p className={s.bioText}>{company.description}</p>}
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

          {activeTab === 'about' && (
            <AboutSection company={company} stats={{ totalRevenue: company.totalRevenue, completedRevenue: company.completedRevenue, completedSalesCount: company.completedSalesCount }} teamMembers={teamMembers} showProfit showTeam lang={lang} />
          )}
        </div>
      </article>
    </div>
  );
}
