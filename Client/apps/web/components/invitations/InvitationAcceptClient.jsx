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

const PARTICLES = [
  { left: '6%', top: '18%', size: 4, delay: '0s', dur: '9s' },
  { left: '14%', top: '72%', size: 3, delay: '-2s', dur: '11s' },
  { left: '22%', top: '38%', size: 5, delay: '-4s', dur: '10s' },
  { left: '31%', top: '82%', size: 3, delay: '-1s', dur: '12s' },
  { left: '39%', top: '12%', size: 4, delay: '-6s', dur: '9.5s' },
  { left: '47%', top: '64%', size: 3, delay: '-3s', dur: '11.5s' },
  { left: '55%', top: '26%', size: 5, delay: '-7s', dur: '10.5s' },
  { left: '63%', top: '78%', size: 3, delay: '-2.5s', dur: '12.5s' },
  { left: '71%', top: '14%', size: 4, delay: '-5s', dur: '9s' },
  { left: '79%', top: '56%', size: 3, delay: '-8s', dur: '11s' },
  { left: '87%', top: '30%', size: 5, delay: '-1.5s', dur: '10s' },
  { left: '93%', top: '70%', size: 3, delay: '-4.5s', dur: '12s' },
  { left: '11%', top: '48%', size: 3, delay: '-6.5s', dur: '10.8s' },
  { left: '58%', top: '88%', size: 4, delay: '-3.5s', dur: '9.8s' },
  { left: '84%', top: '84%', size: 3, delay: '-7.5s', dur: '11.8s' },
  { left: '26%', top: '8%', size: 4, delay: '-9s', dur: '10.2s' },
];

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
  const { t, lang } = usePreferences();
  const [loading, setLoading] = useState(true);
  const [invitation, setInvitation] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmTransfer, setConfirmTransfer] = useState(true);
  const [opening, setOpening] = useState(false);
  const [revealed, setRevealed] = useState(false);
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

  const handleContinueRegister = () => {
    if (!token) return;
    try {
      window.sessionStorage.setItem('bikia_invitation_token', token);
    } catch {}
    router.replace(`/register?invitation=${encodeURIComponent(token)}`);
  };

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

  const canOpen = !loading && Boolean(invitation) && !error && !opening;
  const cardVisible = revealed;
  const fatalError = !loading && Boolean(error) && !invitation;

  const handleOpen = () => {
    if (!canOpen) return;
    setOpening(true);
    window.setTimeout(() => setRevealed(true), 1600);
  };

  const fmtDate = (value) => {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  const companyName = invitation?.company?.name ?? '—';
  const companyInitial = String(companyName).trim().charAt(0).toUpperCase() || 'B';
  const ticketSeed = String(invitation?.id ?? token ?? 'bikia');
  const ticketBars = Array.from({ length: 30 }, (_, i) => {
    const code = ticketSeed.charCodeAt(i % ticketSeed.length) || 0;
    return ((code * 7 + i * 13) % 3 === 0 ? 3 : 1) + ((code + i) % 3);
  });

  return (
    <main className={styles.scene}>
      <div className={styles.ambient} aria-hidden="true">
        <span className={styles.glowA} />
        <span className={styles.glowB} />
        {PARTICLES.map((p, i) => (
          <i
            key={i}
            className={styles.particle}
            style={{
              left: p.left,
              top: p.top,
              width: p.size,
              height: p.size,
              animationDelay: p.delay,
              animationDuration: p.dur,
            }}
          />
        ))}
      </div>

      {fatalError && (
        <section className={`${styles.inviteCard} ${styles.isIn}`}>
          <div className={styles.errorSeal} aria-hidden="true">!</div>
          <p className={styles.alert} role="alert">{error}</p>
          <div className={styles.cardActions}>
            <Link href="/" className={styles.ghostBtn}>{t('login.home')}</Link>
            <Link href="/login" className={styles.primaryLink}>{t('login.submit')}</Link>
          </div>
        </section>
      )}

      {!fatalError && !cardVisible && (
        <div className={styles.envStage}>
          <div
            className={`${styles.envelope} ${opening ? styles.isOpen : ''} ${loading ? styles.isLoading : ''}`}
          >
            <div className={styles.envBack} />
            <div className={styles.envLetter}>
              <span className={styles.envLetterMark}>B</span>
              <p className={styles.envLetterText}>{t('inv.youreInvited')}</p>
            </div>
            <div className={styles.envPocket} />
            <div className={styles.envFlap} />
            <button
              type="button"
              className={`${styles.envSeal} ${opening ? styles.sealBreak : ''}`}
              onClick={handleOpen}
              disabled={!canOpen}
              aria-label={t('inv.openBtn')}
            >
              <span>B</span>
              {opening && <i className={styles.sealRing} />}
            </button>
          </div>

          {loading ? (
            <p className={styles.envStatus}>{t('inv.loading')}</p>
          ) : canOpen ? (
            <div className={styles.envCta}>
              <p className={styles.envCtaTitle}>{t('inv.sealedTitle')}</p>
              <p className={styles.envCtaSub}>{t('inv.sealedSub')}</p>
              <button
                type="button"
                className={styles.openBtn}
                onClick={handleOpen}
                disabled={opening}
              >
                {t('inv.openBtn')}
              </button>
            </div>
          ) : null}
        </div>
      )}

      {cardVisible && invitation && (
        <section className={`${styles.inviteCard} ${styles.isIn}`}>
          <header className={`${styles.cardHead} ${styles.reveal}`} style={{ animationDelay: '80ms' }}>
            <div className={styles.monogram} aria-hidden="true">{companyInitial}</div>
            <p className={styles.eyebrow}>{t('inv.youreInvited')}</p>
            <h1 className={styles.companyName}>{companyName}</h1>
            <p className={styles.inviteLine}>
              <strong>{companyName}</strong> {t('inv.hasInvitedYou')}
            </p>
            <p className={styles.inviteMessage}>{t('inv.inviteMessage')}</p>
            <div className={styles.flourish} aria-hidden="true"><span>◆</span></div>
          </header>

          <dl className={`${styles.details} ${styles.reveal}`} style={{ animationDelay: '180ms' }}>
            <div className={styles.detailRow}>
              <dt>{t('inv.company')}</dt>
              <dd>{companyName}</dd>
            </div>
            <div className={styles.detailRow}>
              <dt>{t('inv.role')}</dt>
              <dd>{roleLabel(invitation.role?.name, t)}</dd>
            </div>
            <div className={styles.detailRow}>
              <dt>{t('inv.email')}</dt>
              <dd>{invitation.email}</dd>
            </div>
            {invitation.invitedByName && (
              <div className={styles.detailRow}>
                <dt>{t('inv.invitedBy')}</dt>
                <dd>{invitation.invitedByName}</dd>
              </div>
            )}
            {invitation.createdAt && (
              <div className={styles.detailRow}>
                <dt>{t('inv.invitedOn')}</dt>
                <dd>{fmtDate(invitation.createdAt)}</dd>
              </div>
            )}
            {invitation.expiresAt && (
              <div className={styles.detailRow}>
                <dt>{t('inv.validUntil')}</dt>
                <dd>{fmtDate(invitation.expiresAt)}</dd>
              </div>
            )}
            {invitation.existingCompany?.name && !invitation.sameCompany && (
              <div className={styles.detailRow}>
                <dt>{t('inv.currentCompany')}</dt>
                <dd>{invitation.existingCompany.name}</dd>
              </div>
            )}
            {existingRoles.length > 0 && (
              <div className={styles.detailRow}>
                <dt>{t('inv.existingRoles')}</dt>
                <dd>{mergedRolesText}</dd>
              </div>
            )}
          </dl>

          <div className={styles.perf} aria-hidden="true" />

          {invitation.userExists ? (
            <form
              className={`${styles.cardForm} ${styles.reveal}`}
              style={{ animationDelay: '280ms' }}
              onSubmit={handleSubmit}
            >
              {error && <p className={styles.alert} role="alert">{error}</p>}

              {invitation.sameCompany ? (
                <p className={styles.note}>{t(invitation.roleTransitionMode === 'SET' ? 'inv.transferNote' : 'inv.mergedNote')}</p>
              ) : (
                <>
                  <p className={styles.note}>{t('inv.transferNote')}</p>
                  <label className={styles.check}>
                    <input type="checkbox" checked={confirmTransfer} onChange={(e) => setConfirmTransfer(e.target.checked)} required />
                    <span>{t('inv.transferConfirm')}</span>
                  </label>
                </>
              )}

              <div className={styles.cardActions}>
                <FlairButton type="submit" className={styles.submit} disabled={submitting}>
                  {submitting ? t('inv.accepting') : t('inv.acceptBtn')}
                </FlairButton>
                <Link href="/" className={styles.decline}>{t('inv.decline')}</Link>
              </div>
            </form>
          ) : (
            <div className={`${styles.cardForm} ${styles.reveal}`} style={{ animationDelay: '280ms' }}>
              <p className={styles.note}>{t('inv.newUserNote')}</p>
              <div className={styles.cardActions}>
                <button
                  type="button"
                  onClick={handleContinueRegister}
                  className={styles.primaryLink}
                >
                  {t('inv.continueRegister')}
                </button>
              </div>
            </div>
          )}

          <div className={`${styles.ticketFoot} ${styles.reveal}`} style={{ animationDelay: '380ms' }}>
            <div className={styles.bars} aria-hidden="true">
              {ticketBars.map((w, i) => <i key={i} style={{ width: w }} />)}
            </div>
            <p className={styles.ticketMeta}>BIKIA · VIP · {String(invitation.id ?? '').slice(0, 8).toUpperCase()}</p>
          </div>
        </section>
      )}
    </main>
  );
}
