import React from 'react';

export default function InteractiveDataCard({
  title,
  subtitle,
  collapsed,
  onToggle,
  onClose,
  className = '',
  children
}) {
  return (
    <section className={`data-card ${className}`.trim()}>
      <div className="data-card-header">
        <button
          type="button"
          className="data-card-toggle"
          onClick={onToggle}
          aria-label={collapsed ? 'Expand card content' : 'Collapse card content'}
        >
          {collapsed ? '▸' : '▾'}
        </button>

        <div className="data-card-headings">
          <p className="data-card-title">{title}</p>
          {subtitle ? <p className="data-card-subtitle">{subtitle}</p> : null}
        </div>

        <button type="button" className="data-card-close" onClick={onClose} aria-label="Close card">
          ×
        </button>
      </div>

      <div className={`data-card-body ${collapsed ? 'collapsed' : ''}`}>{children}</div>
    </section>
  );
}
