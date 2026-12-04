'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { confirmMockPayment, createCoinPurchase, getWalletSummary } from '@/api/payments';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import s from './WalletSection.module.css';

const PRESETS = ['100', '250', '500', '1000', '5000'];

const COPY = {
  en: {
    available: 'Available SPX Balance',
    reserved: 'Reserved in Escrow / Deposits',
    rate: '1 SPX = 1 EGP equivalent on checkout',
    topUpTitle: 'Top Up SPX Wallet',
    amountPh: 'Enter amount (10 - 100,000)',
    chargeBtn: 'Proceed to Payment',
    creating: 'Preparing…',
    checkoutTitle: 'Mock Payment',
    checkoutSub: 'No card details are needed. Confirm the simulated payment to credit SPX to your wallet.',
    payNow: 'Simulate Successful Payment',
    simulateFail: 'Simulate Declined',
    cancel: 'Cancel',
    verifying: 'Verifying payment…',
    paidOk: 'Payment verified and SPX credited to your wallet!',
    paidFail: 'Payment failed or was declined.',
    recentTitle: 'Recent Top-Ups',
    empty: 'No SPX top-ups yet.',
    modeMock: 'Mock Payment',
    modePaymob: 'Paymob Gateway',
    loadErr: 'Could not load wallet summary.',
  },
  ar: {
    available: 'رصيد SPX المتاح',
    reserved: 'الرصيد المحجوز (ضمان / تأمين)',
    rate: '1 SPX يعادل 1 جنيه عند الشحن',
    topUpTitle: 'شحن محفظة SPX',
    amountPh: 'ادخل المبلغ (من 10 إلى 100,000)',
    chargeBtn: 'متابعة للدفع',
    creating: 'جاري التحضير…',
    checkoutTitle: 'دفع تجريبي',
    checkoutSub: 'لا تحتاج إلى إدخال بيانات بطاقة. أكّد الدفع التجريبي لإضافة رصيد SPX إلى محفظتك.',
    payNow: 'محاكاة نجاح الدفع',
    simulateFail: 'محاكاة رفض البطاقة',
    cancel: 'إلغاء',
    verifying: 'جاري التحقق من الدفع…',
    paidOk: 'تم التحقق من الدفع وإضافة رصيد SPX لمحفظتك بنجاح!',
    paidFail: 'فشلت عملية الدفع أو تم رفض البطاقة.',
    recentTitle: 'عمليات الشحن الأخيرة',
    empty: 'لا توجد عمليات شحن بعد.',
    modeMock: 'دفع تجريبي',
    modePaymob: 'بوابة Paymob',
    loadErr: 'تعذر تحميل بيانات المحفظة حالياً.',
  },
};

export default function WalletSection() {
  const { lang } = usePreferences();
  const isAr = lang === 'ar';
  const c = COPY[isAr ? 'ar' : 'en'];
  const searchParams = useSearchParams();

  const [state, setState] = useState({ status: 'loading', data: null });
  const [amount, setAmount] = useState('500');
  const [submitting, setSubmitting] = useState(false);
  const [mockPending, setMockPending] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState({ kind: '', text: '' });

  const load = useCallback(() => {
    getWalletSummary()
      .then((res) => {
        setState({ status: 'done', data: res?.data ?? null });
      })
      .catch(() => {
        setState({ status: 'error', data: null });
      });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const paymentStatus = searchParams.get('paymentStatus');
    if (paymentStatus === 'PAID') {
      setNotice({ kind: 'ok', text: c.paidOk });
    } else if (paymentStatus === 'FAILED') {
      setNotice({ kind: 'error', text: searchParams.get('paymentError') || c.paidFail });
    }
  }, [searchParams, c.paidOk, c.paidFail]);

  const handleCharge = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setNotice({ kind: '', text: '' });
    try {
      const res = await createCoinPurchase(amount.trim());
      const purchase = res?.data;
      if (purchase?.paymentMode === 'MOCK') {
        setMockPending(purchase);
      } else if (purchase?.checkoutUrl) {
        window.location.assign(purchase.checkoutUrl);
      }
    } catch (err) {
      setNotice({ kind: 'error', text: err?.data?.message || err?.message || c.paidFail });
    } finally {
      setSubmitting(false);
    }
  };

  const handleMockConfirm = async (outcome) => {
    if (!mockPending || confirming) return;
    setConfirming(true);
    setNotice({ kind: '', text: '' });
    try {
      const res = await confirmMockPayment(mockPending.id, outcome);
      const resultStatus = res?.data?.status;
      setMockPending(null);
      setNotice({
        kind: resultStatus === 'PAID' ? 'ok' : 'error',
        text: resultStatus === 'PAID' ? c.paidOk : c.paidFail,
      });
      load();
    } catch (err) {
      setNotice({ kind: 'error', text: err?.data?.message || err?.message || c.paidFail });
    } finally {
      setConfirming(false);
    }
  };

  if (state.status === 'loading') {
    return <p className={s.rowSub}>...</p>;
  }
  if (state.status === 'error' || !state.data) {
    return <p className={s.noticeErr}>{c.loadErr}</p>;
  }

  const wallet = state.data;
  const fmt = (v) => Number(v ?? 0).toLocaleString(isAr ? 'ar-EG' : 'en-US', { maximumFractionDigits: 2 });

  return (
    <div className={s.wrap}>
      <div className={s.balanceGrid}>
        <div className={s.balanceCard}>
          <span className={s.balanceLabel}>{c.available}</span>
          <strong className={s.balanceVal}>{fmt(wallet.availableBalance)} SPX</strong>
          <span className={s.balanceSub}>{c.rate}</span>
        </div>
        <div className={s.balanceCard}>
          <span className={s.balanceLabel}>{c.reserved}</span>
          <strong className={s.balanceVal}>{fmt(wallet.reservedBalance)} SPX</strong>
          <span className={s.balanceSub}>SPX</span>
        </div>
      </div>

      <form className={s.panel} onSubmit={handleCharge}>
        <div className={s.panelHead}>
          <h3 className={s.panelTitle}>{c.topUpTitle}</h3>
          <span className={s.modeBadge}>{wallet.paymentMode === 'MOCK' ? c.modeMock : c.modePaymob}</span>
        </div>

        <div className={s.presets}>
          {PRESETS.map((val) => (
            <button key={val} type="button" className={`${s.presetBtn} ${amount === val ? s.presetBtnActive : ''}`} onClick={() => setAmount(val)}>
              {Number(val).toLocaleString(isAr ? 'ar-EG' : 'en-US')} SPX
            </button>
          ))}
        </div>

        <div className={s.formRow}>
          <input type="text" inputMode="decimal" className={s.amountInput} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={c.amountPh} required />
          <button type="submit" className={s.primaryBtn} disabled={submitting}>
            {submitting ? c.creating : c.chargeBtn}
          </button>
        </div>

        {notice.text && (
          <p className={notice.kind === 'error' ? s.noticeErr : s.noticeOk} role="status">
            {notice.text}
          </p>
        )}
      </form>

      {mockPending && (
        <div className={s.checkoutOverlay} role="dialog" aria-modal="true" aria-label={c.checkoutTitle}>
          <div className={s.checkoutCard}>
            <div className={s.checkoutHead}>
              <div>
                <h4 className={s.panelTitle}>{c.checkoutTitle}</h4>
                <p className={s.rowSub}>{c.checkoutSub}</p>
              </div>
              <span className={s.checkoutAmount}>{fmt(mockPending.spxAmount)} SPX</span>
            </div>

            <div className={s.mockActions}>
              <button type="button" className={s.cancelBtn} disabled={confirming} onClick={() => setMockPending(null)}>
                {c.cancel}
              </button>
              <button type="button" className={s.dangerBtn} disabled={confirming} onClick={() => handleMockConfirm('failure')}>
                {c.simulateFail}
              </button>
              <button type="button" className={s.primaryBtn} disabled={confirming} onClick={() => handleMockConfirm('success')}>
                {confirming ? c.verifying : c.payNow}
              </button>
            </div>
          </div>
        </div>
      )}

      <section className={s.panel}>
        <h3 className={s.panelTitle}>{c.recentTitle}</h3>
        {(wallet.recentPurchases?.length ?? 0) === 0 ? (
          <p className={s.rowSub}>{c.empty}</p>
        ) : (
          <div className={s.list}>
            {wallet.recentPurchases.map((p) => (
              <div key={p.id} className={s.row}>
                <div>
                  <div className={s.rowTitle}>
                    {p.paymentProvider} · {p.status}
                  </div>
                  <div className={s.rowSub}>
                    {new Date(p.createdAt).toLocaleDateString(isAr ? 'ar-EG' : 'en-US', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </div>
                </div>
                <span className={s.rowAmount}>+{fmt(p.spxAmount)} SPX</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
