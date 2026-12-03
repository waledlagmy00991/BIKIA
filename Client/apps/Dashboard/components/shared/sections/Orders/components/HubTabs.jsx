// "My purchases" / "Seller orders" switch (top pill tabs).
export default function HubTabs({ view, onChange, labels }) {
  return (
    <div className="so-tabs" role="tablist" style={{ marginBlockStart: 18 }}>
      {['buyer', 'seller'].map((v) => (
        <button key={v} type="button" role="tab" aria-selected={view === v} className={`so-tab ${view === v ? 'so-tabOn' : ''}`} onClick={() => onChange(v)}>
          {labels[v]}
        </button>
      ))}
    </div>
  );
}
