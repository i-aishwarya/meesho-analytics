import React from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const COLORS = {
  PAID: '#4ade80',
  ZERO_SETTLEMENT: '#fbbf24',
  DEDUCTED: '#f87171',
  PENDING: '#94a3b8',
  NOT_APPLICABLE: '#64748b',
};

export default function PaymentStatusChart({ counts }) {
  const data = Object.entries(counts).map(([name, value]) => ({ name, value }));

  return (
    <div className="chart-container">
      <div className="chart-title">Payment Status</div>
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: 'var(--text-secondary)', fontSize: 10 }} />
          <YAxis allowDecimals={false} tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
          <Tooltip
            formatter={(value) => [value.toLocaleString('en-IN'), 'Orders']}
            contentStyle={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 8 }}
            labelStyle={{ color: 'var(--text-secondary)' }}
            itemStyle={{ color: 'var(--text-primary)' }}
          />
          <Bar dataKey="value" radius={[4, 4, 0, 0]}>
            {data.map((entry) => <Cell key={entry.name} fill={COLORS[entry.name] ?? '#475569'} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
