import React, { useState, useMemo } from 'react';
import { parseAmount } from '../logic/numbers.js';

/**
 * Sortable, paginated data table.
 * Props:
 *   columns  — [{ key, label, render?, width?, align? }]
 *   rows     — data array
 *   pageSize — rows per page (default 50)
 *   emptyMsg — message when no rows
 *   searchable — show search bar
 */
export default function DataTable({ columns, rows, pageSize = 50, emptyMsg = 'No data', searchable = false }) {
  const [page, setPage] = useState(0);
  const [sortKey, setSortKey] = useState(null);
  const [sortDir, setSortDir] = useState('asc');
  const [search, setSearch] = useState('');

  const handleSort = (key) => {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortKey(key); setSortDir('asc'); }
    setPage(0);
  };

  const filtered = useMemo(() => {
    if (!search) return rows;
    const q = search.toLowerCase();
    return rows.filter(row =>
      columns.some(col => String(row[col.key] ?? '').toLowerCase().includes(q))
    );
  }, [rows, search, columns]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    return [...filtered].sort((a, b) => {
      const av = a[sortKey] ?? '';
      const bv = b[sortKey] ?? '';
      const an = parseAmount(av), bn = parseAmount(bv);
      const cmp = an !== null && bn !== null ? an - bn : String(av).localeCompare(String(bv));
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [filtered, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const pageRows = sorted.slice(page * pageSize, (page + 1) * pageSize);

  return (
    <div>
      {searchable && (
        <div style={{ marginBottom: 12 }}>
          <input
            className="form-input"
            placeholder="Search…"
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(0); }}
            style={{ maxWidth: 320 }}
            id="data-table-search"
          />
        </div>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {columns.map(col => (
                <th
                  key={col.key}
                  style={{ width: col.width, textAlign: col.align ?? 'left' }}
                  onClick={() => handleSort(col.key)}
                >
                  {col.label}
                  {sortKey === col.key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '32px' }}>
                  {emptyMsg}
                </td>
              </tr>
            ) : pageRows.map((row, i) => (
              <tr key={i}>
                {columns.map(col => (
                  <td key={col.key} style={{ textAlign: col.align ?? 'left' }}>
                    {col.render ? col.render(row[col.key], row) : (row[col.key] ?? '—')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="table-pagination">
          <span>
            {sorted.length.toLocaleString('en-IN')} rows
            {totalPages > 1 && ` · Page ${page + 1} of ${totalPages}`}
          </span>
          {totalPages > 1 && (
            <div className="table-pagination-btns">
              <button className="btn btn-sm btn-ghost" onClick={() => setPage(0)} disabled={page === 0}>«</button>
              <button className="btn btn-sm btn-ghost" onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0}>‹</button>
              <button className="btn btn-sm btn-ghost" onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))} disabled={page >= totalPages - 1}>›</button>
              <button className="btn btn-sm btn-ghost" onClick={() => setPage(totalPages - 1)} disabled={page >= totalPages - 1}>»</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
