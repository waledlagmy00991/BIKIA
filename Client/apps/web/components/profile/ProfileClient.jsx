'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getAccessToken } from '@/api/client';
import { getSession, updateCompanyProfile, updateProfile, uploadAvatar, getCompanyMembers } from '@/api/auth';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import s from './ProfileClient.module.css';

const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const AVATAR_MAX = 5 * 1024 * 1024;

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

const COPY = {
  en: {
    publicCompany: 'View Public Company Page',
    manageCompany: 'Manage Company Profile (Owner)',
    companyName: 'Company Name',
    companyDesc: 'Company Description',
    companyCountry: 'Country',
    companyCity: 'City',
    companyStreet: 'Street Address',
    companyPhone: 'Company Phone',
    saveCompany: 'Save Company Profile',
    companySaved: 'Company profile updated.',
    companyOwnerOnly: 'Only the company owner can edit the public company profile.',
    teamTitle: 'Company Teammates',
  },
  ar: {
    publicCompany: 'عرض صفحة الشركة العامة',
    manageCompany: 'إدارة ملف الشركة (للمالك فقط)',
    companyName: 'اسم الشركة',
    companyDesc: 'نبذة عن الشركة',
    companyCountry: 'الدولة',
    companyCity: 'المدينة',
    companyStreet: 'العنوان التفصيلي',
    companyPhone: 'هاتف الشركة',
    saveCompany: 'حفظ ملف الشركة',
    companySaved: 'تم تحديث ملف الشركة بنجاح.',
    companyOwnerOnly: 'مالك الشركة فقط يمكنه تعديل ملف الشركة العام.',
    teamTitle: 'زملاء الشركة',
  },
};

export default function ProfileClient() {
  const router = useRouter();
  const { t, lang } = usePreferences();
  const c = COPY[lang === 'ar' ? 'ar' : 'en'];
  const [state, setState] = useState({ status: 'loading', me: null, company: null });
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
  const [members, setMembers] = useState(null);
  const fileRef = useRef(null);

  const load = useCallback(() => {
    if (!getAccessToken()) {
      router.replace('/login?next=/dashboard?section=profile');
      return;
    }
    getSession()
      .then((payload) => {
        const user = payload?.data?.user ?? payload?.data ?? null;
        const comp = payload?.data?.company ?? user?.company ?? null;
        setState({ status: 'done', me: user, company: comp });
        if (user) setForm({ name: user.name ?? '', bio: user.bio ?? '', interests: user.interests ?? '' });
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
        setState({ status: 'error', me: null, company: null });
      });
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  const me = state.me;
  const company = state.company;
  const roles = Array.isArray(me?.roles) ? me.roles : [];
  const isOwner = roles.includes('OWNER');
  const verified = String(company?.verificationStatus ?? '').toUpperCase() === 'VERIFIED';

  useEffect(() => {
    if (!me) return;
    let live = true;
    getCompanyMembers()
      .then((res) => {
        if (live) setMembers(Array.isArray(res?.data?.members) ? res.data.members : []);
      })
      .catch(() => {
        if (live) setMembers([]);
      });
    return () => {
      live = false;
    };
  }, [me]);

  const set = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.value }));
  const setComp = (key) => (event) => setCompanyForm((f) => ({ ...f, [key]: event.target.value }));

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
        interests: form.interests.trim(),
      });
      setState((st) => ({
        ...st,
        me: st.me
          ? {
              ...st.me,
              name: form.name.trim(),
              bio: form.bio.trim() || null,
              interests: form.interests.trim() || null,
            }
          : st.me,
      }));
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
      setCompanyNotice({ kind: 'ok', text: c.companySaved });
    } catch (err) {
      const msg = err?.data?.message;
      setCompanyNotice({ kind: 'error', text: typeof msg === 'string' && msg ? msg : t('prof.err.save') });
    } finally {
      setSavingCompany(false);
    }
  };

  if (state.status === 'loading') {
    return <p className="dash-sub">{t('auth.loading')}</p>;
  }
  if (state.status === 'error' || !me) {
    return <p className="dash-sub">{t('prof.loadError')}</p>;
  }

  return (
    <div className={s.wrap}>
      <article className={s.profileCard}>
        <div className={s.cover} />
        <header className={s.profileHead}>
          <div className={s.heroAvatarWrap}>
            <span className={s.profileAvatar}>
              {me.avatarUrl ? <img src={me.avatarUrl} alt={t('prof.photo')} /> : initials(me.name)}
            </span>
            <input ref={fileRef} type="file" accept={AVATAR_TYPES.join(',')} hidden onChange={pickAvatar} />
            <button
              type="button"
              className={s.avatarEditBtn}
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
            >
              {uploading ? t('prof.uploading') : t('prof.changePhoto')}
            </button>
          </div>
          <div className={s.profileTitle}>
            <h2 className={s.name}>{me.name}</h2>
            <p className={s.email}>{me.email}</p>
            <div className={s.badges}>
              {roles.map((role) => (
                <span key={role} className={s.badge}>
                  {String(role)}
                </span>
              ))}
              {company && (
                <Link href={`/companies/${company.id}`} className={s.companyLinkBadge}>
                  {company.name}
                </Link>
              )}
              {me.createdAt && (
                <span className={s.since}>
                  {t('prof.memberSince').replace('{date}', fmtDate(me.createdAt, lang))}
                </span>
              )}
            </div>
          </div>
        </header>
      </article>

      {company && (
        <section className="seller-panel">
          <div className={s.companyRow}>
            <div>
              <h2>{t('prof.company')}</h2>
              <strong>{company.name}</strong>
              <p className={s.muted}>{[company.city, company.country].filter(Boolean).join(', ')}</p>
            </div>
            <div className={s.companyActions}>
              <span className={`${s.badge} ${verified ? s.badgeOk : s.badgeWarn}`}>
                {verified ? t('prof.verified') : t('prof.notVerified')}
              </span>
              <Link href={`/companies/${company.id}`} className={s.viewAs}>
                {c.publicCompany}
              </Link>
            </div>
          </div>
          {!isOwner && <p className={s.muted}>{c.companyOwnerOnly}</p>}
        </section>
      )}

      {isOwner && company && (
        <form className="seller-panel" onSubmit={saveCompany}>
          <h2>{c.manageCompany}</h2>
          <div className={s.gridTwo}>
            <label className="seller-field">
              <span>{c.companyName}</span>
              <input type="text" value={companyForm.name} onChange={setComp('name')} maxLength={120} required />
            </label>
            <label className="seller-field">
              <span>{c.companyPhone}</span>
              <input type="tel" value={companyForm.phone} onChange={setComp('phone')} maxLength={40} />
            </label>
            <label className="seller-field">
              <span>{c.companyCountry}</span>
              <input type="text" value={companyForm.country} onChange={setComp('country')} maxLength={80} />
            </label>
            <label className="seller-field">
              <span>{c.companyCity}</span>
              <input type="text" value={companyForm.city} onChange={setComp('city')} maxLength={80} />
            </label>
          </div>
          <div className="seller-profile-fields" style={{ marginTop: '14px' }}>
            <label className="seller-field">
              <span>{c.companyStreet}</span>
              <input type="text" value={companyForm.street} onChange={setComp('street')} maxLength={160} />
            </label>
            <label className="seller-field">
              <span>{c.companyDesc}</span>
              <textarea
                className={s.textarea}
                rows={3}
                value={companyForm.description}
                onChange={setComp('description')}
                maxLength={800}
              />
            </label>
          </div>
          {companyNotice.text && (
            <p className={`${s.notice} ${companyNotice.kind === 'error' ? s.noticeErr : s.noticeOk}`} role="status">
              {companyNotice.text}
            </p>
          )}
          <div className="seller-profile-actions">
            <button type="submit" className="seller-primary-button" disabled={savingCompany}>
              {savingCompany ? t('prof.saving') : c.saveCompany}
            </button>
          </div>
        </form>
      )}

      {members !== null && (
        <section className="seller-panel">
          <h2>{c.teamTitle}</h2>
          {members.length === 0 ? (
            <p className={s.muted}>{t('prof.teamEmpty')}</p>
          ) : (
            <ul className={s.memberList}>
              {members.map((member) => {
                const self = member.id === me.id;
                const memberRoles = Array.isArray(member.roles) ? member.roles : [];
                return (
                  <li key={member.id} className={s.memberRow}>
                    <span className={s.memberAvatar}>
                      {member.avatarUrl ? <img src={member.avatarUrl} alt="" /> : initials(member.name || member.email)}
                    </span>
                    <div className={s.memberInfo}>
                      <strong>{member.name || member.email}</strong>
                      <p className={s.muted}>{member.email}</p>
                      <div className={s.badges}>
                        {memberRoles.map((role) => (
                          <span key={role} className={s.badge}>
                            {String(role)}
                          </span>
                        ))}
                        {self && <span className={s.badge}>{t('prof.you')}</span>}
                      </div>
                    </div>
                    <button type="button" className={s.viewAs} onClick={() => router.push(`/members/${member.id}`)}>
                      {t('prof.viewProfile')}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <form className="seller-panel" onSubmit={save}>
        <h2>{t('prof.details')}</h2>
        <div className="seller-profile-fields">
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
            <span>{t('prof.bio')}</span>
            <textarea
              className={s.textarea}
              rows={4}
              value={form.bio}
              onChange={set('bio')}
              maxLength={600}
              placeholder={t('prof.bioPh')}
            />
          </label>
          <label className="seller-field">
            <span>{t('prof.interests')}</span>
            <input
              type="text"
              value={form.interests}
              onChange={set('interests')}
              maxLength={300}
              placeholder={t('prof.interestsPh')}
            />
          </label>
        </div>
        {notice.text && (
          <p className={`${s.notice} ${notice.kind === 'error' ? s.noticeErr : s.noticeOk}`} role="status">
            {notice.text}
          </p>
        )}
        <div className="seller-profile-actions">
          <button type="submit" className="seller-primary-button" disabled={saving}>
            {saving ? t('prof.saving') : t('prof.save')}
          </button>
        </div>
      </form>
    </div>
  );
}
