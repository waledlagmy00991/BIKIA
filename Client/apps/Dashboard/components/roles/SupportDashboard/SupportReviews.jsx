'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createTranslator } from '@bikia/i18n/dictionaries';
import {
  addAuctionNote,
  addListingNote,
  escalateSupportListing,
  getSupportAuction,
  getSupportListing,
  listEscalatedAuctions,
  listEscalatedListings,
  reviewSupportAuction,
  reviewSupportListing,
} from '../../../../web/api/support';
import Badge from '../../shared/sections/Orders/components/Badge';
import { Modal, Toast } from '../../shared/sections/Orders/components/Feedback';
import './support.css';

const PAGE_SIZE = 20;
const LISTING_DECISIONS = ['APPROVE', 'REJECT', 'REQUEST_CHANGES'];
const AUCTION_DECISIONS = ['INVESTIGATED', 'ESCALATE', 'REQUEST_CHANGES'];

function useReviewQueue({ language, fetchPage, emptyKey }) {
  const { s, dir } = useMemo(() => createTranslator(language, 'sup'), [language]);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');

  const load = useCallback(async (pageNum) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchPage({ page: pageNum, limit: PAGE_SIZE });
      setItems(Array.isArray(res?.data?.items) ? res.data.items : []);
      setTotal(Number(res?.data?.total ?? 0));
    } catch {
      setItems([]);
      setTotal(0);
      setError(s('rv.error'));
    } finally {
      setLoading(false);
    }
  }, [fetchPage, s]);

  useEffect(() => {
    load(page);
  }, [page, load]);

  useEffect(() => {
    const onRefresh = () => {
      void load(page);
    };
    window.addEventListener('bikia:data-refresh', onRefresh);
    return () => window.removeEventListener('bikia:data-refresh', onRefresh);
  }, [page, load]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) =>
      [item.title, item.listing?.title, item.company?.name, item.listing?.company?.name, item.category?.name]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q)),
    );
  }, [items, query]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return {
    s,
    dir,
    page,
    setPage,
    items,
    visible,
    total,
    loading,
    error,
    query,
    setQuery,
    reload: () => load(page),
    pageCount,
    emptyKey,
  };
}

function QueuePanel({ queue, t, children }) {
  const { s } = queue;
  return (
    <section className="seller-panel sup-tk-panel" aria-label={s('rv.title')}>
      <input
        type="search"
        className="sup-tk-search"
        placeholder={s('rv.search')}
        aria-label={s('rv.search')}
        value={queue.query}
        onChange={(event) => queue.setQuery(event.target.value)}
      />
      {queue.loading ? (
        <p className="sup-muted">{t('common.loading')}</p>
      ) : queue.error ? (
        <div className="sup-empty">
          <strong>{s('rv.error')}</strong>
          <button type="button" className="sup-btn" onClick={queue.reload}>{s('tk.retry')}</button>
        </div>
      ) : queue.visible.length === 0 ? (
        <div className="sup-empty">
          <strong>{s(queue.emptyKey)}</strong>
          <span>{s(`${queue.emptyKey}Desc`)}</span>
        </div>
      ) : (
        <ul className="sup-ticketTable">{children}</ul>
      )}
      {queue.pageCount > 1 && (
        <div className="sup-tk-pager">
          <button type="button" disabled={queue.page <= 1 || queue.loading} onClick={() => queue.setPage((p) => p - 1)}>‹</button>
          <span>{queue.page} / {queue.pageCount}</span>
          <button type="button" disabled={queue.page >= queue.pageCount || queue.loading} onClick={() => queue.setPage((p) => p + 1)}>›</button>
        </div>
      )}
    </section>
  );
}

function MetaRow({ label, value }) {
  if (value === undefined || value === null || value === '') return null;
  return (
    <div className="sup-rv-meta">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function MediaGrid({ media = [] }) {
  const images = media.filter((m) => m?.type !== 'VIDEO' && m?.url).slice(0, 6);
  if (!images.length) return null;
  return (
    <div className="sup-rv-media">
      {images.map((m, i) => (
        <img key={m.id ?? i} src={m.url} alt="" loading="lazy" />
      ))}
    </div>
  );
}

function ReviewHistory({ reviews = [], s, fmtDate }) {
  if (!reviews.length) return null;
  return (
    <div className="sup-rv-reviews">
      <h3>{s('rv.reviews')}</h3>
      <ul>
        {reviews.map((review) => (
          <li key={review.id}>
            <div className="sup-msgMeta">
              <strong>{s(`rv.st.${review.status}`)}</strong>
              <small>{fmtDate(review.createdAt)}</small>
            </div>
            {review.reason && <p>{review.reason}</p>}
            {review.findings && <p className="sup-muted">{review.findings}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function NoteComposer({ busy, placeholder, submitLabel, onSubmit }) {
  const [note, setNote] = useState('');
  return (
    <form
      className="sup-tk-composer"
      onSubmit={(e) => {
        e.preventDefault();
        const value = note.trim();
        if (!value) return;
        onSubmit(value, () => setNote(''));
      }}
    >
      <textarea
        rows={2}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        disabled={busy}
      />
      <button type="submit" className="sup-btn" disabled={busy || !note.trim()}>
        {submitLabel}
      </button>
    </form>
  );
}

export function SupportReviewListings({ t, language = 'en' }) {
  const queue = useReviewQueue({
    language,
    fetchPage: listEscalatedListings,
    emptyKey: 'rv.emptyListings',
  });
  const { s, dir } = queue;
  const date = useMemo(() => createTranslator(language, 'sup').date, [language]);
  const fmtDate = (ts) => {
    const value = ts ? new Date(ts) : null;
    return value && !Number.isNaN(value.getTime()) ? date(value.getTime(), true) : '—';
  };

  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [decision, setDecision] = useState('APPROVE');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const say = useCallback((text, type) => setToast({ text, type, k: Date.now() }), []);

  const loadDetail = useCallback(async (id) => {
    if (!id) return;
    setDetailLoading(true);
    setDetailError('');
    try {
      const res = await getSupportListing(id);
      setDetail(res?.data ?? null);
    } catch {
      setDetail(null);
      setDetailError(s('rv.error'));
    } finally {
      setDetailLoading(false);
    }
  }, [s]);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
    else setDetail(null);
  }, [selectedId, loadDetail]);

  const closeDetail = () => {
    setSelectedId(null);
    setDetail(null);
    setReason('');
    setDecision('APPROVE');
  };

  const needsReason = decision !== 'APPROVE';
  const canSubmit = !busy && (!needsReason || reason.trim().length > 0);

  const submitReview = async () => {
    if (!selectedId || !canSubmit) return;
    setBusy(true);
    try {
      await reviewSupportListing(selectedId, { decision, reason: reason.trim() || undefined });
      say(s('rv.updated'), 'ok');
      closeDetail();
      queue.reload();
    } catch (err) {
      say(err?.message || s('rv.error'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const escalate = async () => {
    const text = reason.trim();
    if (!selectedId || !text) {
      say(s('rv.escalateNeedReason'), 'error');
      return;
    }
    setBusy(true);
    try {
      await escalateSupportListing(selectedId, text);
      say(s('rv.updated'), 'ok');
      closeDetail();
      queue.reload();
    } catch (err) {
      say(err?.message || s('rv.error'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const addNote = async (note, done) => {
    setBusy(true);
    try {
      await addListingNote(selectedId, note);
      say(s('rv.noteAdded'), 'ok');
      done();
    } catch (err) {
      say(err?.message || s('rv.error'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const listing = detail;

  return (
    <div className="sup-tickets" dir={dir}>
      <QueuePanel queue={queue} t={t}>
        {queue.visible.map((item) => (
          <li key={item.id}>
            <button type="button" className="sup-ticketRow" onClick={() => { setSelectedId(item.id); setDetail(item); setDetailLoading(true); }}>
              <span className="sup-ticketMain">
                <strong>{item.title}</strong>
                <small>
                  {item.company?.name ?? '—'} · {item.category?.name ?? '—'} · {fmtDate(item.updatedAt)}
                </small>
              </span>
              <span className="sup-ticketSide">
                <Badge tone="warn">{s('rv.pending')}</Badge>
              </span>
            </button>
          </li>
        ))}
      </QueuePanel>

      {selectedId && (
        <Modal title={listing?.title ?? s('rv.listing')} onClose={closeDetail} closeLabel={t('dash.common.close')} wide>
          {detailLoading && !listing ? (
            <p className="sup-muted">{s('rv.loading')}</p>
          ) : detailError && !listing ? (
            <div className="sup-empty">
              <strong>{s('rv.error')}</strong>
              <button type="button" className="sup-btn" onClick={() => loadDetail(selectedId)}>{s('tk.retry')}</button>
            </div>
          ) : listing ? (
            <div className="sup-tk-detailBody">
              <div className="sup-tk-head">
                <div>
                  <h2>{listing.title}</h2>
                  <p className="sup-muted">
                    {listing.company?.name ?? '—'}
                    {listing.company?.verificationStatus ? ` · ${listing.company.verificationStatus}` : ''}
                  </p>
                </div>
                <Badge tone="warn">{s('rv.pending')}</Badge>
              </div>

              <MediaGrid media={listing.media} />

              <div className="sup-rv-metaGrid">
                <MetaRow label={s('rv.price')} value={listing.price != null ? `${listing.price} ${listing.unit ?? ''}`.trim() : null} />
                <MetaRow label={s('rv.category')} value={listing.category?.name} />
                <MetaRow label={s('rv.location')} value={[listing.governorate, listing.city].filter(Boolean).join(', ') || listing.fullAddress} />
                <MetaRow label={s('rv.condition')} value={listing.condition} />
                <MetaRow label={s('rv.updatedAt')} value={fmtDate(listing.updatedAt)} />
                {listing.auction && (
                  <MetaRow label={s('rv.auction')} value={`${listing.auction.status} · ${listing.auction.startingPrice ?? ''}`} />
                )}
              </div>

              {listing.description && <p className="sup-tk-desc">{listing.description}</p>}

              <ReviewHistory reviews={listing.reviews} s={s} fmtDate={fmtDate} />

              <div className="sup-tk-controls">
                <label className="sup-field">
                  <span>{s('rv.decision')}</span>
                  <select value={decision} disabled={busy} onChange={(e) => setDecision(e.target.value)}>
                    {LISTING_DECISIONS.map((d) => (
                      <option key={d} value={d}>{s(`rv.d.${d}`)}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="sup-field">
                <span>{needsReason ? s('rv.reasonRequired') : s('rv.reasonOptional')}</span>
                <textarea
                  rows={3}
                  className="sup-rv-textarea"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={s('rv.reasonPh')}
                  disabled={busy}
                />
              </label>

              <div className="sup-rv-actions">
                <button type="button" className="sup-btn sup-btnPrimary" disabled={!canSubmit} onClick={submitReview}>
                  {s('rv.submit')}
                </button>
                <button type="button" className="sup-btn" disabled={busy || !reason.trim()} onClick={escalate}>
                  {s('rv.escalate')}
                </button>
              </div>

              <NoteComposer busy={busy} placeholder={s('rv.notePh')} submitLabel={s('rv.addNote')} onSubmit={addNote} />
            </div>
          ) : null}
        </Modal>
      )}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

export function SupportReviewAuctions({ t, language = 'en' }) {
  const queue = useReviewQueue({
    language,
    fetchPage: listEscalatedAuctions,
    emptyKey: 'rv.emptyAuctions',
  });
  const { s, dir } = queue;
  const date = useMemo(() => createTranslator(language, 'sup').date, [language]);
  const fmtDate = (ts) => {
    const value = ts ? new Date(ts) : null;
    return value && !Number.isNaN(value.getTime()) ? date(value.getTime(), true) : '—';
  };

  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [decision, setDecision] = useState('INVESTIGATED');
  const [findings, setFindings] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const say = useCallback((text, type) => setToast({ text, type, k: Date.now() }), []);

  const loadDetail = useCallback(async (id) => {
    if (!id) return;
    setDetailLoading(true);
    setDetailError('');
    try {
      const res = await getSupportAuction(id);
      setDetail(res?.data ?? null);
    } catch {
      setDetail(null);
      setDetailError(s('rv.error'));
    } finally {
      setDetailLoading(false);
    }
  }, [s]);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
    else setDetail(null);
  }, [selectedId, loadDetail]);

  const closeDetail = () => {
    setSelectedId(null);
    setDetail(null);
    setFindings('');
    setDecision('INVESTIGATED');
  };

  const canSubmit = !busy && findings.trim().length > 0;

  const submitReview = async () => {
    if (!selectedId || !canSubmit) return;
    setBusy(true);
    try {
      await reviewSupportAuction(selectedId, { decision, findings: findings.trim() });
      say(s('rv.updated'), 'ok');
      closeDetail();
      queue.reload();
    } catch (err) {
      say(err?.message || s('rv.error'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const addNote = async (note, done) => {
    setBusy(true);
    try {
      await addAuctionNote(selectedId, note);
      say(s('rv.noteAdded'), 'ok');
      done();
    } catch (err) {
      say(err?.message || s('rv.error'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const auction = detail;
  const auctionListing = auction?.listing;
  const bids = Array.isArray(auction?.bids) ? auction.bids : [];
  const deposits = Array.isArray(auction?.deposits) ? auction.deposits : [];

  return (
    <div className="sup-tickets" dir={dir}>
      <QueuePanel queue={queue} t={t}>
        {queue.visible.map((item) => (
          <li key={item.id}>
            <button type="button" className="sup-ticketRow" onClick={() => { setSelectedId(item.id); setDetail(item); setDetailLoading(true); }}>
              <span className="sup-ticketMain">
                <strong>{item.listing?.title ?? '—'}</strong>
                <small>
                  {s('rv.bids')}: {item._count?.bids ?? 0} · {s('rv.deposits')}: {item._count?.deposits ?? 0} · {fmtDate(item.updatedAt)}
                </small>
              </span>
              <span className="sup-ticketSide">
                <Badge tone="warn">{s('rv.pending')}</Badge>
              </span>
            </button>
          </li>
        ))}
      </QueuePanel>

      {selectedId && (
        <Modal title={auctionListing?.title ?? s('rv.auction')} onClose={closeDetail} closeLabel={t('dash.common.close')} wide>
          {detailLoading && !auction ? (
            <p className="sup-muted">{s('rv.loading')}</p>
          ) : detailError && !auction ? (
            <div className="sup-empty">
              <strong>{s('rv.error')}</strong>
              <button type="button" className="sup-btn" onClick={() => loadDetail(selectedId)}>{s('tk.retry')}</button>
            </div>
          ) : auction ? (
            <div className="sup-tk-detailBody">
              <div className="sup-tk-head">
                <div>
                  <h2>{auctionListing?.title ?? '—'}</h2>
                  <p className="sup-muted">
                    {auctionListing?.company?.name ?? '—'}
                    {auctionListing?.company?.verificationStatus ? ` · ${auctionListing.company.verificationStatus}` : ''}
                  </p>
                </div>
                <Badge tone="warn">{s(`rv.auctionStatus.${auction.status}`)}</Badge>
              </div>

              <MediaGrid media={auctionListing?.media} />

              <div className="sup-rv-metaGrid">
                <MetaRow label={s('rv.startingPrice')} value={auction.startingPrice} />
                <MetaRow label={s('rv.reservePrice')} value={auction.reservePrice} />
                <MetaRow label={s('rv.endsAt')} value={fmtDate(auction.endsAt)} />
                <MetaRow label={s('rv.bids')} value={bids.length} />
                <MetaRow label={s('rv.deposits')} value={deposits.length} />
                <MetaRow label={s('rv.depositAmount')} value={auction.depositAmount} />
              </div>

              {auctionListing?.description && <p className="sup-tk-desc">{auctionListing.description}</p>}

              {bids.length > 0 && (
                <div className="sup-rv-reviews">
                  <h3>{s('rv.bids')}</h3>
                  <ul>
                    {bids.slice(0, 10).map((bid) => (
                      <li key={bid.id}>
                        <div className="sup-msgMeta">
                          <strong>{bid.amount}</strong>
                          <small>{fmtDate(bid.createdAt)}</small>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {deposits.length > 0 && (
                <div className="sup-rv-reviews">
                  <h3>{s('rv.deposits')}</h3>
                  <ul>
                    {deposits.slice(0, 10).map((dep) => (
                      <li key={dep.id}>
                        <div className="sup-msgMeta">
                          <strong>{dep.amount} · {dep.status}</strong>
                          <small>{fmtDate(dep.createdAt)}</small>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <ReviewHistory reviews={auctionListing?.reviews} s={s} fmtDate={fmtDate} />

              <div className="sup-tk-controls">
                <label className="sup-field">
                  <span>{s('rv.decision')}</span>
                  <select value={decision} disabled={busy} onChange={(e) => setDecision(e.target.value)}>
                    {AUCTION_DECISIONS.map((d) => (
                      <option key={d} value={d}>{s(`rv.d.${d}`)}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="sup-field">
                <span>{s('rv.findingsRequired')}</span>
                <textarea
                  rows={3}
                  className="sup-rv-textarea"
                  value={findings}
                  onChange={(e) => setFindings(e.target.value)}
                  placeholder={s('rv.findingsPh')}
                  disabled={busy}
                />
              </label>

              <div className="sup-rv-actions">
                <button type="button" className="sup-btn sup-btnPrimary" disabled={!canSubmit} onClick={submitReview}>
                  {s('rv.submit')}
                </button>
              </div>

              <NoteComposer busy={busy} placeholder={s('rv.notePh')} submitLabel={s('rv.addNote')} onSubmit={addNote} />
            </div>
          ) : null}
        </Modal>
      )}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
