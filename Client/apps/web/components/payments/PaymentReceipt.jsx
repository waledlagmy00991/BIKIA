'use client';

import { useMemo } from 'react';
import { createPortal } from 'react-dom';
import FlairButton from '@bikia/ui/FlairButton';
import s from './PaymentReceipt.module.css';

const COPY = {
  en: {
    receipt: 'RECEIPT',
    poweredBy: 'Bikia',
    receiptNo: 'Receipt No.',
    to: 'To',
    method: 'Payment method',
    date: 'Date',
    description: 'Description',
    subtotal: 'Subtotal',
    product: 'Product',
    shipping: 'Shipping',
    total: 'TOTAL',
    paid: 'PAID',
    cardLabel: 'Payment Card',
    download: 'Download Receipt',
    print: 'Print',
    done: 'Done',
    wallet: 'Bikia Wallet',
  },
  ar: {
    receipt: 'إيصال',
    poweredBy: 'بيكيا',
    receiptNo: 'رقم الإيصال',
    to: 'إلى',
    method: 'طريقة الدفع',
    date: 'التاريخ',
    description: 'البيان',
    subtotal: 'الإجمالي الفرعي',
    product: 'المنتج',
    shipping: 'الشحن',
    total: 'الإجمالي',
    paid: 'مدفوع',
    cardLabel: 'بطاقة الدفع',
    download: 'تحميل الإيصال',
    print: 'طباعة',
    done: 'تم',
    wallet: 'محفظة بيكيا',
  },
};

const receiptRef = (value) => {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const clean = raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (clean.length <= 12) return clean || raw;
  return `BKM-${clean.slice(0, 4)}-${clean.slice(4, 8)}`;
};

const fmtAmount = (value, locale) =>
  `${Number(value ?? 0).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US', { maximumFractionDigits: 2 })}`;

const fmtDateTime = (value, locale) =>
  new Date(value).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

function barcodeBars(seed = '') {
  const bars = [];
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  for (let i = 0; i < 44; i += 1) {
    hash = (hash * 1103515245 + 12345) >>> 0;
    bars.push(2 + (hash % 3));
  }
  return bars;
}

function Barcode({ seed, className }) {
  const bars = useMemo(() => barcodeBars(seed), [seed]);
  return (
    <div className={className} aria-hidden="true">
      {bars.map((w, i) => (
        <span key={i} style={{ width: w }} />
      ))}
    </div>
  );
}

const ChipIcon = () => (
  <svg viewBox="0 0 34 26" width="34" height="26" aria-hidden="true">
    <defs>
      <linearGradient id="rcpt-chip" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#f4e3ab" />
        <stop offset="45%" stopColor="#c9a544" />
        <stop offset="100%" stopColor="#8f6f22" />
      </linearGradient>
    </defs>
    <rect x="0.5" y="0.5" width="33" height="25" rx="4.5" fill="url(#rcpt-chip)" stroke="rgba(0,0,0,0.22)" />
    <g stroke="rgba(0,0,0,0.3)" strokeWidth="1" fill="none">
      <path d="M0 8.5H11" />
      <path d="M0 17.5H11" />
      <path d="M23 8.5H34" />
      <path d="M23 17.5H34" />
      <path d="M11 3.5V22.5" />
      <path d="M23 3.5V22.5" />
      <path d="M11 13H23" />
    </g>
  </svg>
);

const ContactlessIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
    <path d="M5.5 9.4a5.4 5.4 0 0 1 0 5.2" />
    <path d="M9.2 7a9.4 9.4 0 0 1 0 10" />
    <path d="M12.9 4.7a13.4 13.4 0 0 1 0 14.6" />
  </svg>
);

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildReceiptHtml({ data, lang, autoPrint = true }) {
  const t = COPY[lang] ?? COPY.en;
  const locale = lang === 'ar' ? 'ar-EG' : 'en-US';
  const amount = fmtAmount(data.amount, locale);
  const currency = data.currency || 'BAME';
  const dateStr = fmtDateTime(data.date, locale);
  const txn = receiptRef(data.transactionId) || '—';
  const bars = barcodeBars(txn);

  const rows = [
    [t.description, data.title],
    [data.partyLabel || t.to, data.partyName],
    data.partySub ? ['', data.partySub] : null,
    [t.method, data.method],
    [t.date, dateStr],
  ].filter(Boolean);

  const bodyRows = rows
    .map(
      ([label, value]) => `
      <tr>
        <td style="color:#6b7280;font-size:12px;padding:5px 0;">${escapeHtml(label)}</td>
        <td style="font-size:12.5px;font-weight:600;text-align:${lang === 'ar' ? 'left' : 'right'};padding:5px 0;word-break:break-word;">${escapeHtml(value ?? '—')}</td>
      </tr>`
    )
    .join('');

  const barcodeSpans = bars
    .map((w) => `<span style="display:inline-block;width:${w}px;height:38px;background:#111;"></span>`)
    .join('');

  return `<!doctype html><html dir="${lang === 'ar' ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><title>${escapeHtml(t.receipt)} ${escapeHtml(txn)}</title>
<style>
  body{font-family:Arial,Helvetica,sans-serif;background:#e5e7eb;margin:0;padding:32px 16px;color:#111;}
  .sheet{max-width:380px;margin:0 auto;background:#fff;border-radius:6px;box-shadow:0 10px 30px rgba(0,0,0,.15);padding:28px 26px 0;position:relative;}
  .brand{font-size:20px;font-weight:800;letter-spacing:.12em;color:#14532d;text-align:center;}
  .sub{text-align:center;font-size:11px;color:#6b7280;letter-spacing:.2em;margin-top:4px;}
  .rule{border-top:1px dashed #d1d5db;margin:16px 0;}
  table{width:100%;border-collapse:collapse;}
  .totals td{font-size:14px;padding:6px 0;}
  .grand{font-size:18px;font-weight:800;border-top:1px dashed #d1d5db;}
  .code{display:flex;justify-content:center;gap:2px;margin:18px 0 6px;}
  .foot{text-align:center;font-size:10px;color:#9ca3af;padding-bottom:22px;}
  .zig{height:12px;margin:0 -26px;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='12'%3E%3Cpath d='M0 0h16l-8 12z' fill='%23ffffff'/%3E%3C/svg%3E") repeat-x left top;background-size:16px 12px;}
  @media print{body{background:#fff;padding:0;}.sheet{box-shadow:none;max-width:100%;}}
</style></head><body>
<div class="sheet">
  <div class="brand">BIKIA</div>
  <div class="sub">${escapeHtml(t.receipt)}</div>
  <div class="rule"></div>
  <table>${bodyRows}</table>
  <div class="rule"></div>
  <table class="totals">
    <tr><td>${escapeHtml(t.subtotal)}</td><td style="text-align:${lang === 'ar' ? 'left' : 'right'};font-weight:600;">${amount} ${escapeHtml(currency)}</td></tr>
    <tr class="grand"><td>${escapeHtml(t.total)}</td><td style="text-align:${lang === 'ar' ? 'left' : 'right'};">${amount} ${escapeHtml(currency)}</td></tr>
  </table>
  <div class="code">${barcodeSpans}</div>
  <div class="foot">${escapeHtml(t.poweredBy)} · ${escapeHtml(dateStr)}</div>
  <div class="zig"></div>
</div>
${autoPrint ? '<script>window.onload=function(){setTimeout(function(){window.print();},250);};</' + 'script>' : ''}
</body></html>`;
}

export default function PaymentReceipt({
  data,
  lang = 'en',
  onClose,
  onDone,
  stamp = true,
  breakdown = null,
  actions = null,
  hidePaper = false,
  hideCard = false,
  showClose = false,
  compact = false,
  busy = false,
}) {
  const t = COPY[lang] ?? COPY.en;
  const locale = lang === 'ar' ? 'ar-EG' : 'en-US';
  if (!data) return null;

  const currency = data.currency || 'BAME';
  const amountText = `${fmtAmount(data.amount, locale)} ${currency}`;

  const openPrintable = (autoPrint) => {
    const html = buildReceiptHtml({ data, lang, autoPrint });
    const win = window.open('', '_blank', 'width=460,height=720');
    if (!win) return;
    win.document.write(html);
    win.document.close();
  };

  const handleDownload = () => openPrintable(false);
  const handlePrint = () => openPrintable(true);
  const handleDone = () => {
    onClose?.();
    onDone?.();
  };

  return createPortal(
    <div className={s.overlay} role="dialog" aria-modal="true" aria-label={t.receipt}>
      <div className={s.popup}>
      {showClose && onClose ? (
        <span className={s.closeWrap}>
          <FlairButton className={s.closeBtn} onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </FlairButton>
        </span>
      ) : null}
      <div className={compact ? `${s.stage} ${s.stageCompact}` : s.stage}>
        {!hideCard && (
        <div className={hidePaper ? `${s.card} ${s.cardSolo}` : s.card}>
          <div className={s.cardTop}>
            <span className={s.cardBrand}>BIKIA</span>
            <span className={s.cardLabel}>{t.cardLabel}</span>
          </div>
          <div className={s.cardMid}>
            <span className={s.cardChip}><ChipIcon /></span>
            <span className={s.cardContactless}><ContactlessIcon /></span>
          </div>
          <div className={s.cardAmount} dir="ltr">{amountText}</div>
          <div className={s.cardBottom}>
            <span className={s.cardNumber}>•••• •••• •••• {currency}</span>
            <span className={s.cardWallet}>{t.wallet}</span>
          </div>
        </div>
        )}

        {!hidePaper && (
        <div className={s.paper}>
          <div className={s.paperHead}>
            <span className={s.paperBrand}>BIKIA</span>
            <span className={s.paperReceipt}>{t.receipt}</span>
          </div>
          <div className={s.paperRule} />
          <dl className={s.paperRows}>
            <div className={s.paperRow}><dt>{t.receiptNo}</dt><dd dir="ltr">{receiptRef(data.transactionId) || '—'}</dd></div>
            <div className={s.paperRow}><dt>{data.partyLabel || t.to}</dt><dd>{data.partyName}</dd></div>
            {data.partySub ? <div className={s.paperRow}><dt /><dd>{data.partySub}</dd></div> : null}
            <div className={s.paperRow}><dt>{t.method}</dt><dd>{data.method}</dd></div>
            <div className={s.paperRow}><dt>{t.date}</dt><dd>{fmtDateTime(data.date, locale)}</dd></div>
          </dl>
          <div className={s.paperRule} />
          {breakdown ? (
            <dl className={s.paperTotals}>
              <div className={s.paperRow}><dt>{t.product}</dt><dd dir="ltr">{breakdown.product}</dd></div>
              <div className={s.paperRow}><dt>{t.shipping}</dt><dd dir="ltr">{breakdown.shipping}</dd></div>
              {breakdown.shippingHint ? <div className={s.paperHint}>{breakdown.shippingHint}</div> : null}
              <div className={`${s.paperRow} ${s.paperRowTotal}`}><dt>{t.total}</dt><dd dir="ltr">{amountText}</dd></div>
            </dl>
          ) : (
            <dl className={s.paperTotals}>
              <div className={s.paperRow}><dt>{t.subtotal}</dt><dd dir="ltr">{amountText}</dd></div>
              <div className={`${s.paperRow} ${s.paperRowTotal}`}><dt>{t.total}</dt><dd dir="ltr">{amountText}</dd></div>
            </dl>
          )}
          <Barcode seed={data.transactionId || String(data.amount)} className={s.barcode} />
          <div className={s.paperFoot}>{t.poweredBy}</div>
          <div className={s.zigzag} aria-hidden="true" />
        </div>
        )}

        {stamp && !hidePaper && (
        <div className={s.stampWrap} aria-hidden="true">
          <span className={s.stamp}>{t.paid}</span>
          <span className={s.stampImpact} />
        </div>
        )}
      </div>

      {actions ?? (
      <div className={s.actions}>
        <button type="button" className={s.ghostBtn} onClick={handlePrint} disabled={busy}>{t.print}</button>
        <button type="button" className={s.ghostBtn} onClick={handleDownload} disabled={busy}>{t.download}</button>
        <button type="button" className={s.primaryBtn} onClick={handleDone} disabled={busy}>{t.done}</button>
      </div>
      )}
      </div>
    </div>,
    document.body
  );
}
