'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createDemandAlert, parseDemandQuery } from '@/api/listings';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import ListingCard from './ListingCard';
import styles from './listings.module.css';

export default function ListingsResults({ results = [], filtered, filters = null }) {
  const { t, lang } = usePreferences();
  const isAr = lang === 'ar';
  const query = String(filters?.q ?? '').trim();

  const [parsed, setParsed] = useState(null);
  const [parsing, setParsing] = useState(false);
  const [alertState, setAlertState] = useState('idle'); // idle | loading | done | auth | error
  const [alertMessage, setAlertMessage] = useState('');

  useEffect(() => {
    setAlertState('idle');
    setAlertMessage('');
    setParsed(null);

    if (!filtered || !query || results.length > 0) {
      setParsing(false);
      return;
    }

    let cancelled = false;
    setParsing(true);
    parseDemandQuery(query)
      .then((res) => {
        if (cancelled) return;
        const data = res?.data ?? res ?? null;
        setParsed(data?.material ? data : { material: query });
      })
      .catch(() => {
        if (!cancelled) setParsed({ material: query });
      })
      .finally(() => {
        if (!cancelled) setParsing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [filtered, query, results.length]);

  const materialLabel = String(parsed?.material || '').trim();

  const handleNotifyMe = async () => {
    const targetMaterial = materialLabel || query;
    if (!targetMaterial || alertState === 'loading' || alertState === 'done') return;
    setAlertState('loading');
    setAlertMessage('');
    try {
      const response = await createDemandAlert({
        material_label: targetMaterial,
        raw_query: query,
        category_id: filters?.category || null,
        condition: filters?.condition || parsed?.condition || null,
        governorate: filters?.country || parsed?.governorate || null,
        city: filters?.city || parsed?.city || null,
      });
      const data = response?.data ?? response ?? {};
      const finalLabel = data?.materialLabel || targetMaterial;
      const companies = Number(data?.notifiedCompaniesCount ?? 0);
      setAlertState('done');
      if (isAr) {
        setAlertMessage(
          companies > 0
            ? `تم تسجيل طلبك! سيتم تنبيهك فور توفر "${finalLabel}"، كما تم إرسال إشعار لـ ${companies} شركة متخصصة.`
            : `تم تسجيل طلبك! سيتم تنبيهك فور توفر "${finalLabel}".`,
        );
      } else {
        setAlertMessage(
          companies > 0
            ? `Alert saved! You'll be notified when "${finalLabel}" is available, and ${companies} matching supplier(s) were notified.`
            : `Alert saved! You'll be notified as soon as "${finalLabel}" becomes available.`,
        );
      }
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        setAlertState('auth');
        setAlertMessage(
          isAr
            ? 'سجّل الدخول أولاً عشان نقدر نسجّل التنبيه على حسابك.'
            : 'Please sign in first to save a restock alert.',
        );
      } else {
        setAlertState('error');
        setAlertMessage(
          err?.message || (isAr ? 'تعذر تسجيل التنبيه حالياً.' : 'Could not save the alert right now.'),
        );
      }
    }
  };

  if (results.length > 0) {
    return (
      <ul className={styles.grid}>
        {results.map((l) => (
          <ListingCard
            key={l.id}
            listing={l}
            labels={{
              favorite: t('listings.favorite'),
              removeFavorite: t('listings.removeFavorite'),
              noImage: t('listings.noImage'),
              viewDetails: t('listings.viewDetails'),
              quantity: t('listings.quantity'),
              currency: t('auc.unit.egp'),
            }}
          />
        ))}
      </ul>
    );
  }

  return (
    <div className={styles.empty} role="status">
      <h2>{filtered ? t('listings.emptyMatch') : t('listings.emptyNone')}</h2>
      <p>{filtered ? t('listings.emptyMatchText') : t('listings.emptyNoneText')}</p>

      {filtered && query && !parsing && materialLabel && (
        <div style={{ marginTop: '14px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            onClick={handleNotifyMe}
            disabled={alertState === 'loading' || alertState === 'done'}
            style={{
              padding: '10px 20px',
              borderRadius: '999px',
              border: 'none',
              background: alertState === 'done' ? '#1f6f43' : '#2e7d32',
              color: '#ffffff',
              fontWeight: 600,
              cursor: alertState === 'done' ? 'default' : 'pointer',
              opacity: alertState === 'loading' ? 0.7 : 1,
            }}
          >
            {alertState === 'loading'
              ? isAr ? 'جارٍ تسجيل التنبيه...' : 'Saving alert...'
              : alertState === 'done'
                ? isAr ? 'تم تفعيل التنبيه ✓' : 'Alert Activated ✓'
                : isAr ? `نبّهني لما يتوفر "${materialLabel}"` : `Notify me when "${materialLabel}" is available`}
          </button>

          {alertMessage && (
            <p style={{ margin: 0, fontSize: '0.92rem', color: alertState === 'error' ? '#c62828' : '#1f6f43' }}>
              {alertMessage}{' '}
              {alertState === 'auth' && (
                <Link href="/login" style={{ textDecoration: 'underline', fontWeight: 600 }}>
                  {isAr ? 'تسجيل الدخول' : 'Sign in'}
                </Link>
              )}
            </p>
          )}
        </div>
      )}

      {filtered && (
        <div style={{ marginTop: '12px' }}>
          <Link href="/listings" className={styles.clear}>
            {t('listings.clear')}
          </Link>
        </div>
      )}
    </div>
  );
}
