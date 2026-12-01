import React from 'react';

/**
 * KPI Card component.
 * Props:
 *   icon       — emoji or string icon
 *   value      — formatted value string
 *   label      — card label
 *   color      — CSS color var (default: accent orange)
 *   trend      — { label, positive } optional trend display
 *   sub        — small subtitle below value
 */
export default function KpiCard({ icon, value, label, color = 'var(--accent)', trend, sub }) {
  return (
    <div className="kpi-card" style={{ '--kpi-color': color }}>
      <span className="kpi-icon">{icon}</span>
      <div className="kpi-value">{value}</div>
      {sub && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 2 }}>{sub}</div>}
      <div className="kpi-label">{label}</div>
      {trend && (
        <div className={`kpi-trend ${trend.positive ? 'positive' : 'negative'}`}>
          {trend.positive ? '▲' : '▼'} {trend.label}
        </div>
      )}
    </div>
  );
}
