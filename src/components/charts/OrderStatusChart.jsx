import React from 'react';
import { PieChart, Pie, Cell, Label, Tooltip, ResponsiveContainer } from 'recharts';
import { ORDER_STATUSES } from '../../logic/orders/orderClassification.js';

const STATUS_COLORS = {
  [ORDER_STATUSES.DELIVERED]:    '#4ade80',
  [ORDER_STATUSES.RTO_COMPLETE]: '#fbbf24',
  [ORDER_STATUSES.RTO_LOCKED]:   '#fb923c',
  [ORDER_STATUSES.CANCELLED]:    '#f87171',
  [ORDER_STATUSES.EXCHANGE]:     '#a78bfa',
  [ORDER_STATUSES.LOST]:         '#94a3b8',
  [ORDER_STATUSES.RETURN]:       '#f43f5e',
  [ORDER_STATUSES.OTHER]:        '#475569',
};

function StatusTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const { name, value, percent } = payload[0].payload;

  return (
    <div className="order-status-tooltip">
      <strong>{name}</strong>
      <div>{value.toLocaleString('en-IN')} orders ({percent.toFixed(1)}%)</div>
    </div>
  );
}

export default function OrderStatusChart({ statusCounts = {} }) {
  const data = Object.entries(statusCounts)
    .filter(([, v]) => v > 0)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
  const totalOrders = data.reduce((sum, entry) => sum + entry.value, 0);
  const dataWithPercentages = data.map((entry) => ({
    ...entry,
    percent: totalOrders > 0 ? (entry.value / totalOrders) * 100 : 0,
  }));

  return (
    <div className="chart-container order-status-card">
      <div className="chart-title">Order Status Breakdown</div>
      <div className="order-status-layout">
        <div className="order-status-donut">
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie
                data={dataWithPercentages}
                cx="50%"
                cy="50%"
                innerRadius="55%"
                outerRadius="80%"
                paddingAngle={2}
                dataKey="value"
                label={false}
                labelLine={false}
                isAnimationActive={false}
              >
                {dataWithPercentages.map((entry) => (
                  <Cell key={entry.name} fill={STATUS_COLORS[entry.name] ?? '#475569'} />
                ))}
                <Label
                  position="center"
                  content={({ viewBox }) => {
                    if (!viewBox) return null;
                    return (
                      <g>
                        <text
                          x={viewBox.cx}
                          y={viewBox.cy - 3}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fill="var(--text-primary)"
                          fontSize="21"
                          fontWeight="700"
                        >
                          {totalOrders.toLocaleString('en-IN')}
                        </text>
                        <text
                          x={viewBox.cx}
                          y={viewBox.cy + 18}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fill="var(--text-secondary)"
                          fontSize="11"
                        >
                          orders
                        </text>
                      </g>
                    );
                  }}
                />
              </Pie>
              <Tooltip content={<StatusTooltip />} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <ul className="order-status-legend">
          {dataWithPercentages.map((entry) => (
            <li className="order-status-legend-item" key={entry.name}>
              <span
                className="order-status-dot"
                style={{ backgroundColor: STATUS_COLORS[entry.name] ?? '#475569' }}
                aria-hidden="true"
              />
              <span className="order-status-name">{entry.name}</span>
              <span className="order-status-count">{entry.value.toLocaleString('en-IN')}</span>
              <span className="order-status-percent">{entry.percent.toFixed(1)}%</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
