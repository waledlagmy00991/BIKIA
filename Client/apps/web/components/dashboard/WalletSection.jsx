'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { confirmMockPayment, createCoinPurchase, createWalletTransfer, getWalletSummary, lookupTransferRecipient } from '@/api/payments';
import { getMe } from '@/api/auth';
import PaymentReceipt from '@/components/payments/PaymentReceipt';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import s from './WalletSection.module.css';
import { CardsSkeleton } from '@/components/shared/Skeletons';

const PRESETS = ['100', '250', '500', '1000', '5000'];
const TRANSFER_PRESETS = ['50', '100', '250', '500'];
const TRANSFER_FEE_RATE = 0.01;

function transferFeeFor(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value * TRANSFER_FEE_RATE * 100) / 100;
}

const COPY = {
  en: {
    available: 'Available BAME Balance',
    reserved: 'Reserved in Escrow / Deposits',
    rate: '1 BAME = 1 EGP equivalent on checkout',
    topUpTitle: 'Top Up BAME Wallet',
    amountPh: 'Enter amount (10 - 100,000)',
    chargeBtn: 'Proceed to Payment',
    creating: 'Preparing…',
    checkoutTitle: 'Card Payment Checkout',
    checkoutSub: 'Enter your card details to verify and credit BAME to your company wallet.',
    holderLabel: 'Cardholder Name',
    holderPh: 'Name on card',
    numberLabel: 'Card Number',
    expiryLabel: 'Expiry (MM/YY)',
    cvvLabel: 'CVV',
    payNow: 'Pay & Verify',
    simulateFail: 'Simulate Declined',
    cancel: 'Cancel',
    verifying: 'Verifying payment…',
    paidOk: 'Payment verified and BAME credited to your wallet!',
    paidFail: 'Payment failed or was declined.',
    cardInvalid: 'Please enter valid card details.',
    recentTitle: 'Recent Top-Ups',
    empty: 'No BAME top-ups yet.',
    modeMock: 'MOCK Card Gateway',
    modePaymob: 'Paymob Gateway',
    loadErr: 'Could not load wallet summary.',
    walletCardTitle: 'BAME Wallet',
    walletCardSub: 'Send coins to any Bikia user',
    sendBtn: 'Send',
    addBtn: 'Top up',
    membersLabel: 'Recent transfer contacts',
    sendTitle: 'Send BAME',
    transferTitle: 'BAME transfer',
    companyLabel: 'Company',
    sendSub: 'Transfer BAME from your wallet to another Bikia user by email.',
    recipientLabel: 'Recipient email',
    recipientPh: 'name@company.com',
    findBtn: 'Find account',
    finding: 'Searching…',
    toLabel: 'Sending to',
    amountLabel: 'Amount (BAME)',
    feeLabel: 'Platform fee (1%)',
    totalLabel: 'Total deducted',
    confirmSend: 'Confirm transfer',
    sending: 'Sending…',
    transferDone: 'Transfer completed successfully!',
    transferFail: 'Transfer failed. Please try again.',
    recentTransfersTitle: 'Recent Transfers',
    transfersEmpty: 'No transfers yet.',
    sentTag: 'Sent',
    receivedTag: 'Received',
    amountInvalid: 'Enter a valid amount',
    insufficient: 'Amount exceeds your available balance',
    hideBalance: 'Hide balance',
    showBalance: 'Show balance',
  },
  ar: {
    available: 'رصيد BAME المتاح',
    reserved: 'الرصيد المحجوز (ضمان / تأمين)',
    rate: '1 BAME يعادل 1 جنيه عند الشحن',
    topUpTitle: 'شحن محفظة BAME',
    amountPh: 'ادخل المبلغ (من 10 إلى 100,000)',
    chargeBtn: 'متابعة للدفع',
    creating: 'جاري التحضير…',
    checkoutTitle: 'الدفع بالبطاقة البنكية',
    checkoutSub: 'ادخل بيانات الفيزا للتحقق من الدفع وإضافة رصيد BAME لمحفظتك.',
    holderLabel: 'الاسم على البطاقة',
    holderPh: 'الاسم كما هو مدون على البطاقة',
    numberLabel: 'رقم البطاقة',
    expiryLabel: 'تاريخ الانتهاء (MM/YY)',
    cvvLabel: 'CVV',
    payNow: 'تأكيد ودفع الآن',
    simulateFail: 'محاكاة رفض البطاقة',
    cancel: 'إلغاء',
    verifying: 'جاري التحقق من الدفع…',
    paidOk: 'تم التحقق من الدفع وإضافة رصيد BAME لمحفظتك بنجاح!',
    paidFail: 'فشلت عملية الدفع أو تم رفض البطاقة.',
    cardInvalid: 'من فضلك ادخل بيانات بطاقة صحيحة.',
    recentTitle: 'عمليات الشحن الأخيرة',
    empty: 'لا توجد عمليات شحن بعد.',
    modeMock: 'بوابة دفع تجريبية (Card)',
    modePaymob: 'بوابة Paymob',
    loadErr: 'تعذر تحميل بيانات المحفظة حالياً.',
    walletCardTitle: 'محفظة BAME',
    walletCardSub: 'ابعت العملات لأي مستخدم على بيكيا',
    sendBtn: 'إرسال',
    addBtn: 'شحن رصيد',
    membersLabel: 'جهات التحويل الأخيرة',
    sendTitle: 'إرسال BAME',
    transferTitle: 'تحويل BAME',
    companyLabel: 'الشركة',
    sendSub: 'حوّل رصيد BAME من محفظتك لأي مستخدم على بيكيا عن طريق الإيميل.',
    recipientLabel: 'إيميل المستلم',
    recipientPh: 'name@company.com',
    findBtn: 'بحث عن الحساب',
    finding: 'جاري البحث…',
    toLabel: 'التحويل إلى',
    amountLabel: 'المبلغ (BAME)',
    feeLabel: 'رسوم المنصة (1%)',
    totalLabel: 'إجمالي الخصم',
    confirmSend: 'تأكيد التحويل',
    sending: 'جاري الإرسال…',
    transferDone: 'تم التحويل بنجاح!',
    transferFail: 'فشل التحويل. حاول مرة أخرى.',
    recentTransfersTitle: 'أحدث التحويلات',
    transfersEmpty: 'لا توجد تحويلات بعد.',
    sentTag: 'مرسل',
    receivedTag: 'مستلم',
    amountInvalid: 'ادخل مبلغ صحيح',
    insufficient: 'المبلغ أكبر من رصيدك المتاح',
    hideBalance: 'إخفاء الرصيد',
    showBalance: 'إظهار الرصيد',
  },
};

const EyeIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const EyeOffIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c6.5 0 10 8 10 8a13.16 13.16 0 0 1-1.67 2.68" />
    <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3.5 8 10 8a9.74 9.74 0 0 0 5.39-1.61" />
    <path d="m2 2 20 20" />
    <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
  </svg>
);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const initialsOf = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || '?';

function formatCardNumber(value) {
  const digits = value.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatExpiry(value) {
  const digits = value.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export default function WalletSection() {
  const { lang } = usePreferences();
  const isAr = lang === 'ar';
  const c = COPY[isAr ? 'ar' : 'en'];
  const searchParams = useSearchParams();

  const [state, setState] = useState({ status: 'loading', data: null });
  const [amount, setAmount] = useState('500');
  const [submitting, setSubmitting] = useState(false);
  const [mockPending, setMockPending] = useState(null);
  const [card, setCard] = useState({ holder: '', number: '', expiry: '', cvv: '' });
  const [cardError, setCardError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState({ kind: '', text: '' });
  const [transferOpen, setTransferOpen] = useState(false);
  const [tEmail, setTEmail] = useState('');
  const [tRecipient, setTRecipient] = useState(null);
  const [tAmount, setTAmount] = useState('100');
  const [tLooking, setTLooking] = useState(false);
  const [tSending, setTSending] = useState(false);
  const [tError, setTError] = useState('');
  const [balanceHidden, setBalanceHidden] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [me, setMe] = useState(null);
  const transferKeyRef = useRef(null);
  const topUpRef = useRef(null);
  const amountRef = useRef(null);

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
    getMe()
      .then((res) => setMe(res?.data ?? null))
      .catch(() => setMe(null));
  }, [load]);

  useEffect(() => {
    const onRefresh = () => load();
    window.addEventListener('bikia:data-refresh', onRefresh);
    return () => window.removeEventListener('bikia:data-refresh', onRefresh);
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
        setCard({ holder: '', number: '', expiry: '', cvv: '' });
        setCardError('');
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
    if (outcome === 'success') {
      const digits = card.number.replace(/\D/g, '');
      const expDigits = card.expiry.replace(/\D/g, '');
      const cvvDigits = card.cvv.replace(/\D/g, '');
      if (card.holder.trim().length < 2 || digits.length < 12 || expDigits.length !== 4 || cvvDigits.length < 3) {
        setCardError(c.cardInvalid);
        return;
      }
    }
    setCardError('');
    setConfirming(true);
    setNotice({ kind: '', text: '' });
    try {
      const res = await confirmMockPayment(mockPending.id, outcome);
      const resultStatus = res?.data?.status;
      setMockPending(null);
      if (resultStatus === 'PAID') {
        setReceipt({
          data: {
            title: c.topUpTitle,
            partyLabel: c.companyLabel,
            partyName: me?.company?.name ?? me?.user?.name ?? '—',
            partySub: me?.company?.name ? me?.user?.name : undefined,
            amount: mockPending.spxAmount,
            currency: 'BAME',
            method: wallet.paymentMode === 'MOCK' ? c.modeMock : c.modePaymob,
            date: new Date().toISOString(),
          },
        });
      } else {
        setNotice({ kind: 'error', text: c.paidFail });
      }
      load();
    } catch (err) {
      setNotice({ kind: 'error', text: err?.data?.message || err?.message || c.paidFail });
    } finally {
      setConfirming(false);
    }
  };

  const openTransfer = () => {
    setTEmail('');
    setTRecipient(null);
    setTAmount('100');
    setTError('');
    setTLooking(false);
    transferKeyRef.current =
      typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `t-${Date.now()}`;
    setTransferOpen(true);
  };

  const closeTransfer = () => {
    if (tSending) return;
    setTransferOpen(false);
    setTError('');
  };

  const lookupRecipient = async (emailValue = tEmail) => {
    const email = String(emailValue ?? '').trim();
    if (!EMAIL_RE.test(email)) {
      setTError(c.recipientPh);
      return;
    }
    setTLooking(true);
    setTError('');
    setTRecipient(null);
    try {
      const res = await lookupTransferRecipient(email);
      setTRecipient(res?.data ?? null);
    } catch (err) {
      setTError(err?.data?.message || err?.message || c.transferFail);
    } finally {
      setTLooking(false);
    }
  };

  const pickContact = (contact) => {
    openTransfer();
    if (contact?.email) {
      setTEmail(contact.email);
      lookupRecipient(contact.email);
    }
  };

  const handleTransfer = async (event) => {
    event.preventDefault();
    if (tSending || !tRecipient) return;
    const amountNum = Number(String(tAmount).trim());
    const available = Number(wallet?.availableBalance ?? 0);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setTError(c.amountInvalid);
      return;
    }
    if (amountNum + transferFeeFor(amountNum) > available) {
      setTError(c.insufficient);
      return;
    }
    setTSending(true);
    setTError('');
    try {
      await createWalletTransfer({
        email: tRecipient.email,
        amount: String(amountNum),
        idempotencyKey: transferKeyRef.current,
      });
      setTransferOpen(false);
      setReceipt({
        data: {
          title: c.transferTitle,
          partyLabel: c.toLabel,
          partyName: `${tRecipient.name ?? ''}${tRecipient.companyName ? ` — ${tRecipient.companyName}` : ''}`.replace(/^ — /, '') || '—',
          partySub: tRecipient.email,
          amount: amountNum,
          currency: 'BAME',
          method: c.walletCardTitle,
          date: new Date().toISOString(),
        },
      });
      load();
    } catch (err) {
      setTError(err?.data?.message || err?.message || c.transferFail);
    } finally {
      setTSending(false);
    }
  };

  const scrollToTopUp = () => {
    topUpRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => amountRef.current?.focus(), 250);
  };

  if (state.status === 'loading') {
    return <CardsSkeleton count={3} />;
  }
  if (state.status === 'error' || !state.data) {
    return <p className={s.noticeErr}>{c.loadErr}</p>;
  }

  const wallet = state.data;
  const fmt = (v) => Number(v ?? 0).toLocaleString(isAr ? 'ar-EG' : 'en-US', { maximumFractionDigits: 2 });

  const contacts = [];
  const seenContacts = new Set();
  for (const transfer of wallet.recentTransfers ?? []) {
    const email = transfer.counterpartyEmail;
    if (!email || seenContacts.has(email)) continue;
    seenContacts.add(email);
    contacts.push({ id: email, name: transfer.counterpartyName, email });
    if (contacts.length >= 3) break;
  }

  return (
    <div className={s.wrap}>
      <section className={s.spxCardWrap} aria-label={c.walletCardTitle}>
        <div className={s.spxCard}>
          <div className={s.spxCardTop}>
            <span className={s.spxCardBrand}>
              <span className={s.spxChip} aria-hidden />
              {c.walletCardTitle}
            </span>
            <span className={s.spxCardTopActions}>
              <span className={s.spxBadge}>BAME</span>
              <button
                type="button"
                className={s.eyeBtn}
                onClick={() => setBalanceHidden((h) => !h)}
                aria-label={balanceHidden ? c.showBalance : c.hideBalance}
                title={balanceHidden ? c.showBalance : c.hideBalance}
              >
                {balanceHidden ? <EyeOffIcon /> : <EyeIcon />}
              </button>
            </span>
          </div>
          <div className={s.spxCardBody}>
            <span className={s.spxCardLabel}>{c.available}</span>
            <strong className={`${s.spxCardBalance} ${balanceHidden ? s.spxCardBalanceHidden : ''}`}>
              {balanceHidden ? '•••• ••••' : fmt(wallet.availableBalance)}
            </strong>
            <span className={s.spxCardSub}>{c.walletCardSub}</span>
          </div>
          <div className={s.spxCardFooter}>
            <span className={s.spxCardNumber}>•••• •••• •••• BAME</span>
            <span className={s.spxCardCompany}>{isAr ? 'بيكيا' : 'Bikia'}</span>
          </div>
        </div>

        <div className={s.spxCardMeta}>
          <div className={s.memberRow} aria-label={c.membersLabel}>
            {contacts.length === 0 ? (
              <span className={s.rowSub}>{c.membersLabel}: —</span>
            ) : (
              contacts.map((contact) => (
                <button
                  key={contact.id}
                  type="button"
                  className={s.memberAvatar}
                  title={`${contact.name} — ${contact.email}`}
                  onClick={() => pickContact(contact)}
                >
                  {initialsOf(contact.name)}
                </button>
              ))
            )}
          </div>
          <div className={s.spxCardActions}>
            <button type="button" className={s.ghostBtn} onClick={scrollToTopUp}>
              {c.addBtn}
            </button>
            <button type="button" className={s.primaryBtn} onClick={openTransfer}>
              {c.sendBtn}
            </button>
          </div>
        </div>
      </section>

      <form className={s.panel} ref={topUpRef} onSubmit={handleCharge}>
        <div className={s.panelHead}>
          <h3 className={s.panelTitle}>{c.topUpTitle}</h3>
          <span className={s.modeBadge}>{wallet.paymentMode === 'MOCK' ? c.modeMock : c.modePaymob}</span>
        </div>

        <div className={s.presets}>
          {PRESETS.map((val) => (
            <button key={val} type="button" className={`${s.presetBtn} ${amount === val ? s.presetBtnActive : ''}`} onClick={() => setAmount(val)}>
              {Number(val).toLocaleString(isAr ? 'ar-EG' : 'en-US')} BAME
            </button>
          ))}
        </div>

        <div className={s.formRow}>
          <input ref={amountRef} type="text" inputMode="decimal" className={s.amountInput} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={c.amountPh} required />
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
          <form className={s.checkoutCard} onSubmit={(e) => { e.preventDefault(); handleMockConfirm('success'); }}>
            <div className={s.checkoutHead}>
              <div>
                <h4 className={s.panelTitle}>{c.checkoutTitle}</h4>
                <p className={s.rowSub}>{c.checkoutSub}</p>
              </div>
              <span className={s.checkoutAmount}>{fmt(mockPending.spxAmount)} BAME</span>
            </div>

            <div className={s.cardGrid}>
              <label className={s.cardField}>
                <span>{c.holderLabel}</span>
                <input type="text" className={s.cardInput} value={card.holder} onChange={(e) => setCard((p) => ({ ...p, holder: e.target.value }))} placeholder={c.holderPh} required />
              </label>

              <label className={s.cardField}>
                <span>{c.numberLabel}</span>
                <input type="text" inputMode="numeric" className={s.cardInput} value={card.number} onChange={(e) => setCard((p) => ({ ...p, number: formatCardNumber(e.target.value) }))} placeholder="4242 4242 4242 4242" maxLength={19} required />
              </label>

              <div className={s.cardGridTwo}>
                <label className={s.cardField}>
                  <span>{c.expiryLabel}</span>
                  <input type="text" inputMode="numeric" className={s.cardInput} value={card.expiry} onChange={(e) => setCard((p) => ({ ...p, expiry: formatExpiry(e.target.value) }))} placeholder="12/28" maxLength={5} required />
                </label>
                <label className={s.cardField}>
                  <span>{c.cvvLabel}</span>
                  <input type="password" inputMode="numeric" className={s.cardInput} value={card.cvv} onChange={(e) => setCard((p) => ({ ...p, cvv: e.target.value.replace(/\D/g, '').slice(0, 4) }))} placeholder="123" maxLength={4} required />
                </label>
              </div>
            </div>

            {cardError && <p className={s.noticeErr}>{cardError}</p>}

            <div className={s.mockActions}>
              <button type="button" className={s.cancelBtn} disabled={confirming} onClick={() => setMockPending(null)}>
                {c.cancel}
              </button>
              <button type="button" className={s.dangerBtn} disabled={confirming} onClick={() => handleMockConfirm('failure')}>
                {c.simulateFail}
              </button>
              <button type="submit" className={s.primaryBtn} disabled={confirming}>
                {confirming ? c.verifying : c.payNow}
              </button>
            </div>
          </form>
        </div>
      )}

      {transferOpen && (
        <div className={s.checkoutOverlay} role="dialog" aria-modal="true" aria-label={c.sendTitle}>
          <form className={s.checkoutCard} onSubmit={handleTransfer}>
            <div className={s.checkoutHead}>
              <div>
                <h4 className={s.panelTitle}>{c.sendTitle}</h4>
                <p className={s.rowSub}>{c.sendSub}</p>
              </div>
              <span className={s.checkoutAmount}>{fmt(wallet.availableBalance)} BAME</span>
            </div>

            <div className={s.cardGrid}>
              <label className={s.cardField}>
                <span>{c.recipientLabel}</span>
                <div className={s.recipientRow}>
                  <input
                    type="email"
                    className={s.cardInput}
                    value={tEmail}
                    onChange={(e) => {
                      setTEmail(e.target.value);
                      setTRecipient(null);
                      setTError('');
                    }}
                    placeholder={c.recipientPh}
                    required
                  />
                  <button type="button" className={s.cancelBtn} disabled={tLooking || tSending} onClick={() => lookupRecipient()}>
                    {tLooking ? c.finding : c.findBtn}
                  </button>
                </div>
              </label>

              {tRecipient && (
                <div className={s.recipientConfirm}>
                  <span className={s.recipientConfirmLabel}>{c.toLabel}</span>
                  <strong className={s.recipientConfirmName}>{tRecipient.name}</strong>
                  <span className={s.rowSub}>
                    {tRecipient.companyName ? `${tRecipient.companyName} · ` : ''}
                    {tRecipient.email}
                  </span>
                </div>
              )}

              <div className={s.cardGrid}>
                <div className={s.presets}>
                  {TRANSFER_PRESETS.map((val) => (
                    <button
                      key={val}
                      type="button"
                      className={`${s.presetBtn} ${tAmount === val ? s.presetBtnActive : ''}`}
                      onClick={() => setTAmount(val)}
                    >
                      {Number(val).toLocaleString(isAr ? 'ar-EG' : 'en-US')} BAME
                    </button>
                  ))}
                </div>
                <label className={s.cardField}>
                  <span>{c.amountLabel}</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    className={s.cardInput}
                    value={tAmount}
                    onChange={(e) => setTAmount(e.target.value)}
                    required
                  />
                </label>
              </div>

              <div className={s.recipientConfirm}>
                <span className={s.recipientConfirmLabel}>{c.feeLabel}</span>
                <strong className={s.recipientConfirmName}>
                  {`${fmt(transferFeeFor(tAmount))} BAME`}
                </strong>
                <span className={s.rowSub}>
                  {`${c.totalLabel}: ${fmt(Number(String(tAmount).trim() || 0) + transferFeeFor(tAmount))} BAME`}
                </span>
              </div>
            </div>

            {tError && <p className={s.noticeErr} role="alert">{tError}</p>}

            <div className={s.mockActions}>
              <button type="button" className={s.cancelBtn} disabled={tSending} onClick={closeTransfer}>
                {c.cancel}
              </button>
              <button type="submit" className={s.primaryBtn} disabled={tSending || tLooking || !tRecipient}>
                {tSending ? c.sending : c.confirmSend}
              </button>
            </div>
          </form>
        </div>
      )}

      <section className={s.panel}>
        <h3 className={s.panelTitle}>{c.recentTransfersTitle}</h3>
        {(wallet.recentTransfers?.length ?? 0) === 0 ? (
          <p className={s.rowSub}>{c.transfersEmpty}</p>
        ) : (
          <div className={s.list}>
            {wallet.recentTransfers.map((t) => (
              <div key={t.id} className={s.row}>
                <div>
                  <div className={s.rowTitle}>
                    {t.direction === 'sent' ? c.sentTag : c.receivedTag} · {t.counterpartyName}
                  </div>
                  <div className={s.rowSub}>
                    {t.counterpartyCompany}
                    {' · '}
                    {new Date(t.createdAt).toLocaleDateString(isAr ? 'ar-EG' : 'en-US', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </div>
                </div>
                <span className={t.direction === 'sent' ? s.rowAmountSent : s.rowAmount}>
                  {t.direction === 'sent' ? '−' : '+'}{fmt(t.amount)} BAME
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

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
                <span className={s.rowAmount}>+{fmt(p.spxAmount)} BAME</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {receipt && (
        <PaymentReceipt
          data={receipt.data}
          lang={lang}
          onClose={() => setReceipt(null)}
          onDone={() => {
            setReceipt(null);
            load();
          }}
        />
      )}
    </div>
  );
}
