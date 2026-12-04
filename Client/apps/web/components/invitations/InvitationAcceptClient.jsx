'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import FlairButton from '@bikia/ui/FlairButton';
import { setAccessToken } from '@/api/client';
import { acceptInvitation, completeInvitation } from '@/api/invitations';
import { writeProfileUpdate } from '@/lib/profile-update';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import styles from './InvitationAccept.module.css';

const ROLE_KEYS = {
  OWNER: 'dash.permissions.owner',
  ADMIN: 'dash.permissions.admin',
  SELLER: 'dash.permissions.seller',
  BUYER: 'dash.permissions.buyer',
};

function resolveDashboardRole(roles = [], fallbackRole = '') {
  const normalized = [
    ...(Array.isArray(roles) ? roles : []),
    ...(fallbackRole ? [fallbackRole] : []),
  ]
    .map((item) => String(item ?? '').trim().toUpperCase())
    .filter(Boolean);

  if (normalized.some((r) => ['OWNER', 'COMPANY_OWNER', 'OWNER_COMPANY'].includes(r))) return 'COMPANY_OWNER';
  if (normalized.some((r) => ['ADMIN', 'COMPANY_ADMIN', 'ADMIN_COMPANY'].includes(r))) return 'COMPANY_ADMIN';
  if (normalized.includes('SELLER') && normalized.includes('BUYER')) return 'SELLER_BUYER';
  if (normalized.includes('BUYER')) return 'BUYER';
  if (normalized.includes('DRIVER')) return 'DRIVER';
  if (normalized.includes('SELLER')) return 'SELLER';
  return '';
}

function roleLabel(roleName, t) {
  const key = ROLE_KEYS[String(roleName ?? '').trim().toUpperCase()];
  return key ? t(key) : String(roleName ?? '');
}

export default function InvitationAcceptClient() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get('token') ?? '';
  const { t } = usePreferences();
  const [loading, setLoading] = useState(true);
  const [invitation, setInvitation] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmTransfer, setConfirmTransfer] = useState(false);
  const tRef = useRef(t);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  useEffect(() => {
    if (!token) {
      setError(tRef.current('inv.invalid'));
      setLoading(false);
      return undefined;
    }
    let alive = true;
    setLoading(true);
    setError('');
    acceptInvitation(token)
      .then((res) => {
        if (!alive) return;
        setInvitation(res?.data ?? null);
      })
      .catch((err) => {
        if (!alive) return;
        setError(err?.message || tRef.current('inv.invalid'));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [token]);

  useEffect(() => {
    if (invitation && !invitation.userExists && token) {
      try {
        window.sessionStorage.setItem('bikia_invitation_token', token);
      } catch {}
      router.replace(`/register?invitation=${encodeURIComponent(token)}`);
    }
  }, [invitation, token, router]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!invitation || submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const payload = { token };
      if (!invitation.userExists) {
        payload.name = name.trim();
        payload.phone = phone.trim();
        payload.password = password;
      } else if (invitation.requiresTransferConfirmation) {
        payload.confirmTransfer = confirmTransfer;
      }
      const res = await completeInvitation(payload);
      const accessToken = res?.data?.accessToken;
      if (accessToken) setAccessToken(accessToken);
      const assignedRoles = Array.isArray(res?.data?.roles) && res.data.roles.length
        ? res.data.roles
        : Array.isArray(res?.data?.user?.roles)
          ? res.data.user.roles
          : [];
      const targetRole = resolveDashboardRole(assignedRoles, res?.data?.role ?? invitation?.role?.name);
      if (res?.data?.user?.id) {
        writeProfileUpdate({
          name: res.data.user.name ?? '',
          avatar: res.data.user.avatarUrl ?? '',
          role: targetRole,
        }, res.data.user.id);
      }
      const nextUrl = targetRole
        ? `/dashboard?section=home&role=${encodeURIComponent(targetRole)}`
        : '/dashboard?section=home';
      window.location.assign(nextUrl);
    } catch (err) {
      setError(err?.message || t('auth.err.generic'));
      setSubmitting(false);
    }
  };

  const existingRoles = Array.isArray(invitation?.existingRoles) ? invitation.existingRoles : [];
  const mergedRolesText = existingRoles.map((item) => roleLabel(item, t)).join(' · ');

  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <div className={styles.head}>
          <h1 className={styles.title}>{t('inv.title')}</h1>
          <p className={styles.sub}>{t('inv.sub')}</p>
        </div>

        {loading && <p className={styles.sub}>{t('inv.loading')}</p>}

        {!loading && error && (
          <div className={styles.form}>
            <p className={styles.alert} role="alert">{error}</p>
            {!invitation && (
              <div className={styles.actions}>
                <Link href="/" className={styles.linkBtn}>{t('login.home')}</Link>
                <Link href="/login" className={styles.linkBtn}>{t('login.submit')}</Link>
              </div>
            )}
          </div>
        )}

        {!loading && invitation && invitation.userExists && (
          <form className={styles.form} onSubmit={handleSubmit}>
            <dl className={styles.facts}>
              <div>
                <dt>{t('inv.company')}</dt>
                <dd>{invitation.company?.name ?? '—'}</dd>
              </div>
              <div>
                <dt>{t('inv.role')}</dt>
                <dd>{roleLabel(invitation.role?.name, t)}</dd>
              </div>
              <div>
                <dt>{t('inv.email')}</dt>
                <dd>{invitation.email}</dd>
              </div>
              {invitation.existingCompany?.name && !invitation.sameCompany && (
                <div>
                  <dt>{t('inv.currentCompany')}</dt>
                  <dd>{invitation.existingCompany.name}</dd>
                </div>
              )}
              {existingRoles.length > 0 && (
                <div>
                  <dt>{t('inv.existingRoles')}</dt>
                  <dd>{mergedRolesText}</dd>
                </div>
              )}
            </dl>

            {invitation.sameCompany ? (
              <p className={styles.note}>{t(invitation.roleTransitionMode === 'SET' ? 'inv.transferNote' : 'inv.mergedNote')}</p>
            ) : !invitation.userExists ? (
              <>
                <p className={styles.note}>{t('inv.newUserNote')}</p>
                <label className={styles.field}>
                  <span>{t('dash.permissions.name')}</span>
                  <input className={styles.input} type="text" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} />
                </label>
                <label className={styles.field}>
                  <span>{t('auth.err.phoneRequired')}</span>
                  <input className={styles.input} type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} />
                </label>
                <label className={styles.field}>
                  <span>{t('login.password')}</span>
                  <input className={styles.input} type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
                </label>
              </>
            ) : (
              <>
                <p className={styles.note}>{t(invitation.requiresOwnerReset ? 'inv.ownerResetNote' : 'inv.transferNote')}</p>
                <label className={styles.check}>
                  <input type="checkbox" checked={confirmTransfer} onChange={(e) => setConfirmTransfer(e.target.checked)} required />
                  <span>{t(invitation.requiresOwnerReset ? 'inv.ownerResetConfirm' : 'inv.transferConfirm')}</span>
                </label>
              </>
            )}

            <FlairButton type="submit" className={styles.submit} disabled={submitting}>
              {submitting ? t('inv.accepting') : t('inv.acceptBtn')}
            </FlairButton>
          </form>
        )}
      </section>
    </main>
  );
}
