import React from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { formatINR } from '../../logic/formatters.js';

/**
 * Displays the payment-week settlement trend from the shared analysis.
 */
export default function ProfitTrendChart({ analysis }) {
  const data = analysis?.settlementTrend ?? [];

  if (data.length === 0) {
    return (
      <div className="chart-container">
        <div className="chart-title">Settlement Trend (by Week)</div>
        <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 40 }}>No data</div>
      </div>
    );
  }

  return (
    <div className="chart-container">
      <div className="chart-title">Settlement Trend (by Payment Week)</div>
      <ResponsiveContainer width="100%" height={260}>
        <LineChart data={data} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey="week" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
          <YAxis tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}K`} tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
          <Tooltip
            formatter={(value) => [formatINR(value), 'Settlement']}
            contentStyle={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 8 }}
            labelStyle={{ color: 'var(--text-secondary)' }}
            itemStyle={{ color: 'var(--accent)' }}
          />
          <Line type="monotone" dataKey="revenue" stroke="var(--accent)" strokeWidth={2} dot={{ fill: 'var(--accent)', r: 4 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
