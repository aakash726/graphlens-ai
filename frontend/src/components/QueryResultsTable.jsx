import React, { useMemo } from 'react';

const META_KEYS = new Set(['elementId', 'labels', 'type', 'startNodeElementId', 'endNodeElementId']);

function normalizeValue(value) {
  if (value === null || value === undefined) {
    return '';
  }

  if (Array.isArray(value)) {
    return value.map((item) => normalizeValue(item)).filter(Boolean).join(', ');
  }

  if (typeof value === 'object') {
    if (value.properties && typeof value.properties === 'object') {
      return normalizeObject(value.properties);
    }

    return normalizeObject(value);
  }

  return String(value);
}

function normalizeObject(obj) {
  const entries = Object.entries(obj || {}).filter(([key, val]) => !META_KEYS.has(key) && val !== undefined);
  const compact = entries.map(([key, val]) => `${key}: ${normalizeValue(val)}`).join(' | ');
  return compact;
}

function toTabularRows(rows) {
  return (rows || []).map((row) => {
    const normalized = {};
    for (const [key, value] of Object.entries(row || {})) {
      normalized[key] = normalizeValue(value);
    }
    return normalized;
  });
}

export default function QueryResultsTable({ rows = [] }) {
  const tableRows = useMemo(() => toTabularRows(rows), [rows]);

  const columns = useMemo(() => {
    const all = new Set();
    for (const row of tableRows) {
      for (const key of Object.keys(row)) {
        all.add(key);
      }
    }
    return Array.from(all);
  }, [tableRows]);

  if (!tableRows.length || !columns.length) {
    return (
      <section className="results-panel" aria-label="query result table">
        <h3>Query Results</h3>
        <p className="results-empty">No rows returned yet.</p>
      </section>
    );
  }

  return (
    <section className="results-panel" aria-label="query result table">
      <h3>Query Results</h3>
      <div className="results-table-wrap">
        <table className="results-table">
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column}>{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tableRows.map((row, index) => (
              <tr key={`row-${index}`}>
                {columns.map((column) => (
                  <td key={`${column}-${index}`}>{row[column] || '-'}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
