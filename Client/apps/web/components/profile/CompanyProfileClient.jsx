'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getCompanyProfile } from '@/api/users';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import s from './ProfileClient.module.css';

const initials = (name) =>
  String(name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase() || 'CO';

const COPY = {
  en: {
    loading: 'Loading company profile...',
    notFound: 'Company profile not found.',
    backHome: 'Back to Listings',
    verified: 'Verified Company',
    pending: 'Pending Verification',
    members: 'team members',
    listings: 'published listings',
    about: 'About Company',
    location: 'Location',
    activeListings: 'Published Listings',
    noListings: 'No published listings yet.',
  },
  ar: {
    loading: 'جاري تحميل ملف الشركة...',
    notFound: 'ملف الشركة غير موجود.',
    backHome: 'العودة للإعلانات',
    verified: 'شركة موثّقة',
    pending: 'قيد التوثيق',
    members: 'عضو في الفريق',
    listings: 'إعلان منشور',
    about: 'عن الشركة',
    location: 'الموقع',
    activeListings: 'الإعلانات المنشورة',
    noListings: 'لا توجد إعلانات منشورة حالياً.',
  },
};

export default function CompanyProfileClient({ companyId }) {
  const { lang, t } = usePreferences();
  const c = COPY[lang === 'ar' ? 'ar' : 'en'];
  const [state, setState] = useState({ status: 'loading', company: null });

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
        <p className={s.muted}>{c.loading}</p>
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

  return (
    <div className={s.pageWrap}>
      <article className={s.profileCard}>
        <div className={s.cover} />

        <header className={s.profileHead}>
          <span className={s.profileAvatar}>{initials(company.name)}</span>
          <div className={s.profileTitle}>
            <div className={s.badges}>
              <h1 className={s.name}>{company.name}</h1>
              <span className={`${s.badge} ${verified ? s.badgeOk : s.badgeWarn}`}>
                {verified ? c.verified : c.pending}
              </span>
            </div>
            {address && <p className={s.headline}>{address}</p>}
          </div>
        </header>

        <div className={s.statsRow}>
          <span>
            <strong>{company.listingsCount ?? 0}</strong> {c.listings}
          </span>
          <span>
            <strong>{company.membersCount ?? 0}</strong> {c.members}
          </span>
        </div>

        {company.description && (
          <section className={s.modalBlock}>
            <h4>{c.about}</h4>
            <p>{company.description}</p>
          </section>
        )}

        <section className={s.modalBlock}>
          <h4>{c.activeListings}</h4>
          {(company.listings?.length ?? 0) === 0 ? (
            <p className={s.muted}>{c.noListings}</p>
          ) : (
            <div className={s.listingGrid}>
              {company.listings.map((item) => (
                <Link key={item.id} href={`/listings/${item.id}`} className={s.listingCard}>
                  <span className={s.listingThumb}>
                    {item.image ? <img src={item.image} alt="" /> : '📦'}
                  </span>
                  <span className={s.listingInfo}>
                    <strong>{item.title}</strong>
                    <b>
                      {Number(item.price).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US')} {t('auc.unit.egp')}
                    </b>
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </article>
    </div>
  );
}
