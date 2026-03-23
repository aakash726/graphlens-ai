import React from 'react';

export default function QueryInspector({ cypher, rows }) {
  return (
    <section className="query-panel card">
      <h2>Generated Cypher</h2>
      <pre>{cypher || 'No query generated yet.'}</pre>
      <h3>Result Rows</h3>
      <pre>{rows ? JSON.stringify(rows, null, 2) : 'No rows yet.'}</pre>
    </section>
  );
}
