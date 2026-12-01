import { TABS } from '../constants';

// "New Requests / Awaiting Payment / Orders & Shipping" tabs with counters.
export default function OrderTabs({ tab, onChange, counts, s }) {
  return (
    <div className="so-tabs" role="tablist">
      {TABS.map((t) => (
        <button key={t} type="button" role="tab" aria-selected={tab === t} className={`so-tab ${tab === t ? 'so-tabOn' : ''}`} onClick={() => onChange(t)}>
          {s(`tab_${t}`)}
          <span className="so-count">{counts[t]}</span>
        </button>
      ))}
    </div>
  );
}
