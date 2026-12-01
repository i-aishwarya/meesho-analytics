import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { formatINR } from '../../logic/formatters.js';

/**
 * Top N SKUs by net profit (grouped by Catalog ID).
 */
export default function SkuProfitChart({ skuData, topN = 10 }) {
  const data = (skuData || []).filter((s) => s.netProfit !== null).slice(0, topN).map((s) => ({
    name: s.catalogId.length > 12 ? s.catalogId.slice(0, 12) + '…' : s.catalogId,
    fullName: s.catalogId,
    netProfit: s.netProfit,
  }));

  if (data.length === 0) {
    return (
      <div className="chart-container chart-full">
        <div className="chart-title">Top SKUs by Net Profit</div>
        <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 40 }}>
          Upload product costs to see per-SKU profit
        </div>
      </div>
    );
  }

  return (
    <div className="chart-container chart-full">
      <div className="chart-title">Top {topN} SKUs by Net Profit (by Catalog ID)</div>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={data} margin={{ top: 5, right: 20, left: 10, bottom: 40 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
            angle={-30}
            textAnchor="end"
            interval={0}
          />
          <YAxis
            tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}K`}
            tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
          />
          <Tooltip
            formatter={(value, _, props) => [formatINR(value), props.payload.fullName]}
            contentStyle={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 8 }}
            labelStyle={{ color: 'var(--text-secondary)' }}
            itemStyle={{ color: 'var(--teal)' }}
          />
          <Bar dataKey="netProfit" radius={[4, 4, 0, 0]}>
            {data.map((entry, i) => (
              <Cell key={i} fill={entry.netProfit >= 0 ? 'var(--teal)' : 'var(--red)'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
