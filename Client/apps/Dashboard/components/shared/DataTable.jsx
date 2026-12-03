function displayValue(value) {
  if (value == null || typeof value === 'object') return '—';
  return String(value);
}

export default function DataTable({ rows = [], emptyText }) {
  const columns = Object.keys(rows[0] ?? {}).filter((key) => key !== 'id').slice(0, 5);

  if (!rows.length || !columns.length) {
    return <p className="dashboard-empty-state">{emptyText}</p>;
  }

  return (
    <div style={{ overflowX: 'auto', border: '1px solid var(--line)', borderRadius: 14 }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', color: 'var(--ink)', textAlign: 'start' }}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} style={{ padding: 14, borderBottom: '1px solid var(--line)', textAlign: 'start' }}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.id ?? index}>
              {columns.map((column) => (
                <td key={column} style={{ padding: 14, borderBottom: '1px solid var(--line)' }}>
                  {displayValue(row[column])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
