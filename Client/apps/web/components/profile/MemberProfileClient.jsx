'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getPublicProfile } from '@/api/users';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import s from './ProfileClient.module.css';

const initials = (name) =>
  String(name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase() || 'BI';

const fmtDate = (iso, lang) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric' });
};

export default function MemberProfileClient({ userId }) {
  const { t, lang } = usePreferences();
  const [state, setState] = useState({ status: 'loading', profile: null });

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
    return <p className="dash-sub">{t('auth.loading')}</p>;
  }
  if (state.status === 'error' || !state.profile) {
    return (
      <div className={s.pageWrap}>
        <p className="dash-sub">{t('prof.notFound')}</p>
        <Link href="/dashboard?section=profile" className={s.backLink}>{t('prof.backToTeam')}</Link>
      </div>
    );
  }

  const p = state.profile;
  const roles = Array.isArray(p.roles) ? p.roles : [];
  const interests = String(p.interests ?? '')
    .split(/[،,]/)
    .map((i) => i.trim())
    .filter(Boolean);

  return (
    <div className={s.pageWrap}>
      <article className={s.profileCard}>
        <div className={s.cover} />

        <header className={s.profileHead}>
          <span className={s.profileAvatar}>
            {p.avatarUrl ? <img src={p.avatarUrl} alt="" /> : initials(p.name)}
          </span>
          <div className={s.profileTitle}>
            <h1 className={s.name}>{p.name}</h1>
            <p className={s.headline}>
              {roles.join(' · ')}
              {p.companyName && p.companyId ? (
                <>
                  {' — '}
                  <Link href={`/companies/${p.companyId}`} className={s.companyLinkBadge}>
                    {p.companyName}
                  </Link>
                </>
              ) : p.companyName ? (
                ` — ${p.companyName}`
              ) : null}
            </p>
            {p.companyLocation && <p className={s.email}>{p.companyLocation}</p>}
          </div>
        </header>

        <div className={s.statsRow}>
          <span><strong>{p.listingsCount ?? 0}</strong> {t('prof.listings')}</span>
          {p.createdAt && (
            <span>{t('prof.memberSinceLabel')} {fmtDate(p.createdAt, lang)}</span>
          )}
        </div>

        {p.bio && (
          <section className={s.modalBlock}>
            <h4>{t('prof.about')}</h4>
            <p>{p.bio}</p>
          </section>
        )}

        {interests.length > 0 && (
          <section className={s.modalBlock}>
            <h4>{t('prof.interests')}</h4>
            <div className={s.interestChips}>
              {interests.map((interest) => (
                <span key={interest} className={s.interestChip}>{interest}</span>
              ))}
            </div>
          </section>
        )}

        {(p.listings?.length ?? 0) > 0 && (
          <section className={s.modalBlock}>
            <h4>{t('prof.recentListings')}</h4>
            <div className={s.listingGrid}>
              {p.listings.map((item) => (
                <Link key={item.id} href={`/listings/${item.id}`} className={s.listingCard}>
                  <span className={s.listingThumb}>
                    {item.image ? <img src={item.image} alt="" /> : '📦'}
                  </span>
                  <span className={s.listingInfo}>
                    <strong>{item.title}</strong>
                    <b>{Number(item.price).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US')} {t('auc.unit.egp')}</b>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </article>
    </div>
  );
}
