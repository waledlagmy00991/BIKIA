import { STATUS_OPTIONS } from '../constants';

// Search + Status filter (+ Type filter on "Awaiting Payment") + results counter.
export default function OrdersToolbar({ tab, query, onQuery, status, onStatus, kind, onKind, total, s }) {
  return (
    <div className="so-toolbar">
      <input type="search" className="so-input" placeholder={s('search')} aria-label={s('search')} value={query} onChange={(e) => onQuery(e.target.value)} />
      <label className="so-select">
        <span>{s('filter_status')}</span>
        <select value={status} onChange={(e) => onStatus(e.target.value)}>
          <option value="all">{s('all')}</option>
          {STATUS_OPTIONS[tab].map((v) => (
            <option key={v} value={v}>{s(tab === 'requests' ? `reqStatus_${v}` : tab === 'awaiting' ? `awStatus_${v}` : `ship_${v}`)}</option>
          ))}
        </select>
      </label>
      {tab === 'awaiting' && (
        <label className="so-select">
          <span>{s('filter_type')}</span>
          <select value={kind} onChange={(e) => onKind(e.target.value)}>
            <option value="all">{s('all')}</option>
            <option value="listing">{s('type_listing')}</option>
            <option value="auction">{s('type_auction')}</option>
          </select>
        </label>
      )}
      <span className="so-results">{s('results', { n: total })}</span>
    </div>
  );
}
