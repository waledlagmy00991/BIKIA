'use client';

import { useEffect, useMemo, useState } from 'react';
import { createTranslator } from '@bikia/i18n/dictionaries';
import StatCard from '../../shared/StatCard';
import Badge from '../../shared/sections/Orders/components/Badge';
import './support.css';
import { get } from '../../../../web/api/client';
import {
  listSupportDisputes,
  listSupportReports,
  listSupportTickets,
} from '../../../../web/api/support';

const TICKET_STATUSES = ['OPEN', 'IN_PROGRESS', 'WAITING_FOR_USER'];

async function totalOf(request) {
  try {
    const res = await request;
    return Number(res?.data?.total ?? 0);
  } catch {
    return null;
  }
}

function statusTone(status) {
  if (status === 'OPEN') return 'warn';
  if (status === 'IN_PROGRESS') return 'info';
  if (status === 'WAITING_FOR_USER') return 'neutral';
  if (status === 'RESOLVED') return 'ok';
  return 'muted';
}

export default function SupportOverview({ t, language = 'en', onOpenTicket }) {
  const { s, date } = useMemo(() => createTranslator(language, 'sup'), [language]);
  const fmtDate = (ts) => {
    const value = ts ? new Date(ts) : null;
    return value && !Number.isNaN(value.getTime()) ? date(value.getTime(), true) : '—';
  };
  const [counts, setCounts] = useState(null);
  const [recent, setRecent] = useState([]);
  const [failed, setFailed] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const onRefresh = () => setRefreshTick((v) => v + 1);
    window.addEventListener('bikia:data-refresh', onRefresh);
    return () => window.removeEventListener('bikia:data-refresh', onRefresh);
  }, []);

  useEffect(() => {
    let live = true;
    const ticketTotals = Promise.all(
      TICKET_STATUSES.map((status) =>
        totalOf(listSupportTickets({ status, limit: 1 })),
      ),
    );
    Promise.all([
      ticketTotals,
      totalOf(listSupportDisputes({ status: 'OPEN', limit: 1 })),
      totalOf(listSupportReports({ status: 'OPEN', limit: 1 })),
      listSupportTickets({ limit: 5 }).catch(() => null),
      get('/admin/dashboard').catch(() => null),
    ]).then(([statuses, disputes, reports, recentRes, dashRes]) => {
      if (!live) return;
      setCounts({
        statuses,
        disputes,
        reports,
        totals: dashRes?.data?.totals ?? null,
      });
      setRecent(Array.isArray(recentRes?.data?.items) ? recentRes.data.items : []);
      setFailed(
        statuses.every((v) => v === null) &&
          disputes === null &&
          reports === null &&
          !dashRes?.data?.totals,
      );
    });
    return () => {
      live = false;
    };
  }, [refreshTick]);

  const num = (value) => (value === null || value === undefined ? '—' : value);
  const available = counts !== null && !failed;
  const totals = counts?.totals ?? null;

  const cards = [
    { key: 'open', label: s('ov.kpi.open'), value: counts ? num(counts.statuses[0]) : '—' },
    { key: 'progress', label: s('ov.kpi.progress'), value: counts ? num(counts.statuses[1]) : '—' },
    { key: 'waiting', label: s('ov.kpi.waiting'), value: counts ? num(counts.statuses[2]) : '—' },
    { key: 'disputes', label: s('ov.kpi.disputes'), value: counts ? num(counts.disputes) : '—' },
    { key: 'reports', label: s('ov.kpi.reports'), value: counts ? num(counts.reports) : '—' },
    { key: 'users', label: s('ov.kpi.users'), value: totals ? num(totals.users) : '—' },
    { key: 'companies', label: s('ov.kpi.companies'), value: totals ? num(totals.companies) : '—' },
    { key: 'listings', label: s('ov.kpi.listings'), value: totals ? num(totals.listings) : '—' },
    { key: 'orders', label: s('ov.kpi.orders'), value: totals ? num(totals.orders) : '—' },
  ];

  return (
    <div className="sup-overview">
      <section className="bikia-stat-grid sup-stat-grid" aria-label={s('nav.tickets')}>
        {cards.map((card) => (
          <StatCard
            key={card.key}
            title={card.label}
            primaryLabel={card.label}
            primaryValue={card.value}
            available={available}
          />
        ))}
      </section>

      <section className="seller-panel sup-recent">
        <div className="sup-recentHead">
          <h2>{s('ov.recent')}</h2>
        </div>
        {recent.length === 0 ? (
          <p className="sup-muted">{t('dash.common.noData')}</p>
        ) : (
          <ul className="sup-ticketList">
            {recent.map((ticket) => (
              <li key={ticket.id}>
                <button type="button" className="sup-ticketRow" onClick={() => onOpenTicket?.(ticket)}>
                  <span className="sup-ticketMain">
                    <strong>{ticket.subject}</strong>
                    <small>
                      {ticket.user?.name ?? ticket.user?.email ?? '—'} · {fmtDate(ticket.createdAt)}
                    </small>
                  </span>
                  <Badge tone={statusTone(ticket.status)}>{s(`st.${ticket.status}`)}</Badge>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {failed && <p className="sup-muted">{s('ov.unavailable')}</p>}
    </div>
  );
}
