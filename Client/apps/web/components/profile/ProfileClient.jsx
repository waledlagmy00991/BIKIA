'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import FlairButton from '@bikia/ui/FlairButton';
import { ensureAccessToken } from '@/api/client';
import {
  getAddresses,
  getProfileInterests,
  getSession,
  setDefaultAddress,
  updateCompanyProfile,
  updateProfile,
  uploadAvatar,
} from '@/api/auth';
import { getMyProfileSummary } from '@/api/users';
import { governoratesFor } from '@bikia/i18n/dictionaries';
import { writeProfileUpdate } from '@/lib/profile-update';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import ActivityHeatmap from './ActivityHeatmap';
import InterestsManager from './InterestsManager';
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

const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const AVATAR_MAX = 5 * 1024 * 1024;

export default function ProfileClient() {
  const router = useRouter();
  const { t, lang } = usePreferences();
  const isAr = lang === 'ar';
  const pc = PROFILE_COPY[isAr ? 'ar' : 'en'];
  const govNames = governoratesFor(lang);

  const [state, setState] = useState({ status: 'loading', me: null, company: null, summary: null });
  const [activeTab, setActiveTab] = useState('feed');
  const [feedFilter, setFeedFilter] = useState('all');
  const [form, setForm] = useState({ name: '', bio: '', interests: '' });
  const [companyForm, setCompanyForm] = useState({
    name: '',
    description: '',
    country: '',
    city: '',
    street: '',
    phone: '',
  });
  const [saving, setSaving] = useState(false);
  const [savingCompany, setSavingCompany] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState({ kind: '', text: '' });
  const [companyNotice, setCompanyNotice] = useState({ kind: '', text: '' });
  const [addresses, setAddresses] = useState([]);
  const [interestNames, setInterestNames] = useState('');
  const [addressBusy, setAddressBusy] = useState(false);
  const fileRef = useRef(null);

  const load = useCallback(async () => {
    const token = await ensureAccessToken();
    if (!token) {
      router.replace('/login?next=/dashboard?section=profile');
      return;
    }
    Promise.all([getSession(), getMyProfileSummary().catch(() => null), getProfileInterests().catch(() => null)])
      .then(([sessionRes, summaryRes, interestsRes]) => {
        const user = sessionRes?.data?.user ?? sessionRes?.data ?? null;
        const comp = sessionRes?.data?.company ?? user?.company ?? null;
        const summary = summaryRes?.data ?? null;
        const interestCats = interestsRes?.data?.categories;
        if (Array.isArray(interestCats) && interestCats.length) {
          setInterestNames(interestCats.map((item) => item.name).join('، '));
        }
        setState({ status: 'done', me: user, company: comp, summary });
        if (user) {
          setForm({
            name: user.name ?? '',
            bio: user.bio ?? '',
            interests: user.interests ?? '',
          });
          writeProfileUpdate(
            {
              name: user.name ?? '',
              avatar: user.avatarUrl ?? '',
            },
            user.id,
          );
        }
        if (comp) {
          setCompanyForm({
            name: comp.name ?? '',
            description: comp.description ?? '',
            country: comp.country ?? '',
            city: comp.city ?? '',
            street: comp.street ?? '',
            phone: comp.phone ?? '',
          });
        }
      })
      .catch((err) => {
        if (err?.status === 401) {
          router.replace('/login?next=/dashboard?section=profile');
          return;
        }
        setState({ status: 'error', me: null, company: null, summary: null });
      });
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  const me = state.me;
  const company = state.company?.isPlatformAccount ? null : state.company;
  const summary = state.summary;
  const roles = Array.isArray(me?.roles) ? me.roles : [];
  const isOwner = roles.includes('OWNER');
  const isAdmin = roles.includes('ADMIN');
  const isSellerOrOwner = isOwner || isAdmin || roles.includes('SELLER');
  const isBuyerOrAdmin = isOwner || isAdmin || roles.includes('BUYER');
  const verified = String(company?.verificationStatus ?? '').toUpperCase() === 'VERIFIED';

  useEffect(() => {
    if (!me) return undefined;
    let live = true;
    const syncAddresses = () => {
      getAddresses()
        .then((res) => {
          if (live) setAddresses(Array.isArray(res?.data?.addresses) ? res.data.addresses : []);
        })
        .catch(() => {
          if (live) setAddresses([]);
        });
    };
    syncAddresses();
    window.addEventListener('bikia:addresses-updated', syncAddresses);
    return () => {
      live = false;
      window.removeEventListener('bikia:addresses-updated', syncAddresses);
    };
  }, [me]);

  useEffect(() => {
    if (notice.kind !== 'ok') return undefined;
    const timer = setTimeout(() => setNotice({ kind: '', text: '' }), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (companyNotice.kind !== 'ok') return undefined;
    const timer = setTimeout(() => setCompanyNotice({ kind: '', text: '' }), 5000);
    return () => clearTimeout(timer);
  }, [companyNotice]);

  const defaultAddress = addresses.find((item) => item.isDefault) ?? addresses[0] ?? null;

  const set = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.value }));
  const setComp = (key) => (event) => setCompanyForm((f) => ({ ...f, [key]: event.target.value }));

  const fillCompanyFromAddress = () => {
    if (!defaultAddress) return;
    const gov = govNames[defaultAddress.gov] ?? '';
    const building = defaultAddress.building ? `${t('addr.building')} ${defaultAddress.building}` : '';
    const streetLine = [defaultAddress.street, building, defaultAddress.details].filter(Boolean).join(', ');
    setCompanyForm((current) => ({
      ...current,
      country: current.country || 'Egypt',
      city: [defaultAddress.city, gov].filter(Boolean).join(', '),
      street: streetLine,
      phone: defaultAddress.phone || current.phone,
    }));
  };

  const makeAddressDefault = async (addressId) => {
    if (addressBusy) return;
    setAddressBusy(true);
    try {
      const res = await setDefaultAddress(addressId);
      const updated = res?.data?.address;
      if (updated) {
        setAddresses((list) => list.map((item) => ({ ...item, isDefault: item.id === updated.id })));
        window.dispatchEvent(new Event('bikia:addresses-updated'));
      }
    } catch {
      setNotice({ kind: 'error', text: t('addr.saveErr') });
    } finally {
      setAddressBusy(false);
    }
  };

  const pickAvatar = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!AVATAR_TYPES.includes(file.type)) {
      setNotice({ kind: 'error', text: t('prof.err.avatarType') });
      return;
    }
    if (file.size > AVATAR_MAX) {
      setNotice({ kind: 'error', text: t('prof.err.avatarSize') });
      return;
    }
    setUploading(true);
    setNotice({ kind: '', text: '' });
    try {
      const res = await uploadAvatar(file);
      const url = res?.data?.user?.avatarUrl;
      if (url) {
        setState((st) => ({ ...st, me: { ...st.me, avatarUrl: url } }));
        writeProfileUpdate({ avatar: url }, me?.id ?? '');
        setNotice({ kind: 'ok', text: t('prof.photoUpdated') });
      }
    } catch {
      setNotice({ kind: 'error', text: t('prof.err.save') });
    } finally {
      setUploading(false);
    }
  };

  const save = async (event) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setNotice({ kind: '', text: '' });
    try {
      await updateProfile({
        name: form.name.trim(),
        bio: form.bio.trim(),
      });
      setState((st) => ({
        ...st,
        me: st.me
          ? {
              ...st.me,
              name: form.name.trim(),
              bio: form.bio.trim() || null,
            }
          : st.me,
      }));
      writeProfileUpdate({ name: form.name.trim() }, me?.id ?? '');
      setNotice({ kind: 'ok', text: t('prof.saved') });
    } catch (err) {
      const msg = err?.data?.message;
      setNotice({ kind: 'error', text: typeof msg === 'string' && msg ? msg : t('prof.err.save') });
    } finally {
      setSaving(false);
    }
  };

  const saveCompany = async (event) => {
    event.preventDefault();
    if (savingCompany || !isOwner) return;
    setSavingCompany(true);
    setCompanyNotice({ kind: '', text: '' });
    try {
      const res = await updateCompanyProfile(companyForm);
      const updated = res?.data?.company;
      if (updated) {
        setState((st) => ({ ...st, company: { ...st.company, ...updated } }));
      }
      setCompanyNotice({ kind: 'ok', text: t('prof.companySaved') });
    } catch (err) {
      const msg = err?.data?.message;
      setCompanyNotice({ kind: 'error', text: typeof msg === 'string' && msg ? msg : t('prof.err.save') });
    } finally {
      setSavingCompany(false);
    }
  };

  if (state.status === 'loading') {
    return <ProfileSkeleton />;
  }
  if (state.status === 'error' || !me) {
    return <p className="dash-sub">{t('prof.loadError')}</p>;
  }

  const stats = summary?.stats ?? {};
  const listings = summary?.listings ?? [];
  const auctions = summary?.auctions ?? [];
  const recentPurchases = summary?.recentPurchases ?? [];
  const teamMembers = summary?.teamMembers ?? [];
  const heatmap = summary?.activityHeatmap ?? [];
  const locationText = [company?.city, company?.country].filter(Boolean).join(', ');
  const interestsSource = interestNames || String(me.interests ?? '');
  const interests = interestsSource
    .split(/[،,]/)
    .map((i) => i.trim())
    .filter(Boolean);

  const statItems = isSellerOrOwner
    ? [
        { label: pc.publishedListings, value: Number(stats.listingsCount ?? 0).toLocaleString(isAr ? 'ar-EG' : 'en-US') },
        { label: pc.activeAuctions, value: Number(stats.auctionsCount ?? 0).toLocaleString(isAr ? 'ar-EG' : 'en-US') },
        { label: pc.revenueEgp, value: `${fmtMoney(stats.totalRevenue, lang)} ${pc.egp}`, accent: true },
      ]
    : [
        { label: pc.purchasesLabel, value: Number(stats.purchasesCount ?? 0).toLocaleString(isAr ? 'ar-EG' : 'en-US') },
        { label: pc.bidsLabel, value: Number(stats.bidsCount ?? 0).toLocaleString(isAr ? 'ar-EG' : 'en-US') },
        { label: pc.totalSpent, value: `${fmtMoney(stats.totalSpent, lang)} ${pc.egp}`, accent: true },
      ];

  const showPurchasesTab = isBuyerOrAdmin || recentPurchases.length > 0;

  return (
    <div className={s.wrap}>
      <article className={s.profileCard}>
        <div className={s.cover} />

        <div className={s.headerBlock}>
          <div className={s.avatarActionRow}>
            <div className={s.heroAvatarWrap}>
              <span className={s.profileAvatar}>
                {me.avatarUrl ? <img src={me.avatarUrl} alt={t('prof.photo')} /> : initials(me.name)}
                <span className={s.onlineDot} aria-hidden="true" />
              </span>
              <input ref={fileRef} type="file" accept={AVATAR_TYPES.join(',')} hidden onChange={pickAvatar} />
              <FlairButton type="button" className={s.flairAction} onClick={() => fileRef.current?.click()} disabled={uploading}>
                {uploading ? t('prof.uploading') : t('prof.changePhoto')}
              </FlairButton>
            </div>

            <div className={s.headerActions}>
              {company && (
                <FlairButton href={`/companies/${company.id}`} className={s.flairAction}>
                  {t('prof.publicCompany')}
                </FlairButton>
              )}
              {isSellerOrOwner && (
                <FlairButton href="/listings/new" className={s.flairAction}>
                  + {t('nav.addListing')}
                </FlairButton>
              )}
              <FlairButton type="button" className={s.flairAction} onClick={() => setActiveTab((prev) => (prev === 'edit' ? 'feed' : 'edit'))}>
                {activeTab === 'edit' ? pc.listingsAndAuctions : pc.editProfile}
              </FlairButton>
            </div>
          </div>

          <div className={s.identityRow}>
            <h2 className={s.name}>{me.name}</h2>
            {company && (
              <span className={verified ? s.verifiedPill : s.pendingPill}>
                {verified ? `✓ ${pc.verified}` : pc.pending}
              </span>
            )}
            {roles.map((r) => (
              <span key={r} className={s.rolePill}>
                {String(r)}
              </span>
            ))}
          </div>

          <div className={s.metaLine}>
            <span>{me.email}</span>
            {company && (
              <>
                <span className={s.metaDot}>•</span>
                <Link href={`/companies/${company.id}`} className={s.companyInlineLink}>
                  {company.name}
                </Link>
              </>
            )}
            {locationText && (
              <>
                <span className={s.metaDot}>•</span>
                <span>{locationText}</span>
              </>
            )}
            {me.createdAt && (
              <>
                <span className={s.metaDot}>•</span>
                <span>
                  {pc.memberSince} {fmtDate(me.createdAt, lang)}
                </span>
              </>
            )}
          </div>

          {me.bio && <p className={s.bioText}>{me.bio}</p>}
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

            <button type="button" role="tab" aria-selected={activeTab === 'edit'} className={`${s.tabBtn} ${activeTab === 'edit' ? s.tabBtnActive : ''}`} onClick={() => setActiveTab('edit')}>
              <span>{pc.editProfile}</span>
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
            <AboutSection bio={me.bio} interests={interests} company={company} stats={stats} teamMembers={teamMembers} showProfit={isSellerOrOwner} showTeam={Boolean(company)} currentUserId={me.id} lang={lang} />
          )}

          {activeTab === 'edit' && (
            <div className={s.editGrid}>
              <form className={s.formPanel} onSubmit={save}>
                <h4 className={s.sectionHeading}>{t('prof.details')}</h4>
                <div className={s.formGridTwo}>
                  <label className="seller-field">
                    <span>{t('prof.fullName')}</span>
                    <input name="name" type="text" value={form.name} onChange={set('name')} maxLength={120} required />
                  </label>
                  <label className="seller-field">
                    <span>{t('prof.email')}</span>
                    <input type="email" value={me.email ?? ''} disabled />
                  </label>
                  <label className="seller-field">
                    <span>{t('prof.phone')}</span>
                    <input type="tel" value={me.phone ?? ''} disabled />
                  </label>
                  <label className="seller-field">
                    <span>{t('prof.interests')}</span>
                    <InterestsManager t={t} onChange={setInterestNames} />
                  </label>
                </div>
                <label className="seller-field">
                  <span>{t('prof.bio')}</span>
                  <textarea className={s.textarea} rows={3} value={form.bio} onChange={set('bio')} maxLength={600} placeholder={t('prof.bioPh')} />
                </label>
                {notice.text && (
                  <p className={`${s.notice} ${notice.kind === 'error' ? s.noticeErr : s.noticeOk}`} role="status">
                    {notice.text}
                  </p>
                )}
                <div>
                  <FlairButton type="submit" className={s.flairAction} disabled={saving}>
                    {saving ? t('prof.saving') : t('prof.save')}
                  </FlairButton>
                </div>
              </form>

              {isOwner && company && (
                <form className={s.formPanel} onSubmit={saveCompany}>
                  <h4 className={s.sectionHeading}>{t('prof.manageCompany')}</h4>
                  <div className={s.formGridTwo}>
                    <label className="seller-field">
                      <span>{t('prof.companyName')}</span>
                      <input type="text" value={companyForm.name} onChange={setComp('name')} maxLength={120} required />
                    </label>
                    <label className="seller-field">
                      <span>{t('prof.companyPhone')}</span>
                      <input type="tel" value={companyForm.phone} onChange={setComp('phone')} maxLength={40} />
                    </label>
                    <label className="seller-field">
                      <span>{t('prof.companyCountry')}</span>
                      <input type="text" value={companyForm.country} onChange={setComp('country')} maxLength={80} />
                    </label>
                    <label className="seller-field">
                      <span>{t('prof.companyCity')}</span>
                      <input type="text" value={companyForm.city} onChange={setComp('city')} maxLength={80} />
                    </label>
                  </div>
                  <label className="seller-field">
                    <span>{t('prof.companyStreet')}</span>
                    <input type="text" value={companyForm.street} onChange={setComp('street')} maxLength={160} />
                  </label>
                  <label className="seller-field">
                    <span>{t('prof.companyDesc')}</span>
                    <textarea className={s.textarea} rows={3} value={companyForm.description} onChange={setComp('description')} maxLength={800} />
                  </label>
                  {companyNotice.text && (
                    <p className={`${s.notice} ${companyNotice.kind === 'error' ? s.noticeErr : s.noticeOk}`} role="status">
                      {companyNotice.text}
                    </p>
                  )}
                  <div className={s.companyActions}>
                    {defaultAddress && (
                      <FlairButton type="button" className={s.flairAction} onClick={fillCompanyFromAddress}>
                        {t('prof.useDefaultAddress')}
                      </FlairButton>
                    )}
                    <FlairButton type="submit" className={s.flairAction} disabled={savingCompany}>
                      {savingCompany ? t('prof.saving') : t('prof.saveCompany')}
                    </FlairButton>
                  </div>
                </form>
              )}

              <section className={s.formPanel}>
                <div className={s.companyActions} style={{ justifyContent: 'space-between' }}>
                  <h4 className={s.sectionHeading}>{t('addr.title')}</h4>
                  <FlairButton href="/dashboard?section=addresses" className={s.flairAction}>
                    + {t('addr.add')}
                  </FlairButton>
                </div>
                {addresses.length === 0 ? (
                  <p className={s.muted}>{t('addr.emptyTitle')}</p>
                ) : (
                  <ul className={s.memberList}>
                    {addresses.map((addr) => (
                      <li key={addr.id} className={s.memberRow}>
                        <div className={s.memberInfo}>
                          <div className={s.badges}>
                            <strong>{govNames[addr.gov] ?? ''} · {addr.city}</strong>
                            {addr.isDefault && <span className={s.badge}>{t('addr.default')}</span>}
                          </div>
                          <p className={s.muted}>{addr.street}, {t('addr.building')} {addr.building}</p>
                          <p className={s.muted}>{addr.details}</p>
                          <p className={s.muted} dir="ltr">{addr.phone}</p>
                        </div>
                        {!addr.isDefault && (
                          <FlairButton type="button" className={s.flairAction} disabled={addressBusy} onClick={() => makeAddressDefault(addr.id)}>
                            {t('addr.makeDefault')}
                          </FlairButton>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}
        </div>
      </article>
    </div>
  );
}
