import React from 'react';
import { useAppContext } from '../state/AppContext.jsx';
import KpiCard from '../components/KpiCard.jsx';
import DataTable from '../components/DataTable.jsx';
import OrderStatusChart from '../components/charts/OrderStatusChart.jsx';
import ProfitTrendChart from '../components/charts/ProfitTrendChart.jsx';
import SkuProfitChart from '../components/charts/SkuProfitChart.jsx';
import PaymentStatusChart from '../components/charts/PaymentStatusChart.jsx';
import PaymentMonthChart from '../components/charts/PaymentMonthChart.jsx';
import { formatINR, formatPercent, formatCompact } from '../logic/formatters.js';

const SKU_COLUMNS = [
  { key: 'catalogId',    label: 'Catalog ID',   width: 140 },
  { key: 'sku',          label: 'SKU',          width: 150 },
  { key: 'orderCount',   label: 'Orders',       width: 80,  align: 'right' },
  { key: 'settlement',   label: 'Settlement',   width: 120, align: 'right', render: (v) => formatINR(v) },
  { key: 'cogs',         label: 'COGS',         width: 110, align: 'right',
    render: (v, row) => row.hasMissingCost ? '— ⚠️' : formatINR(v) },
  { key: 'netProfit',    label: 'Net Profit',   width: 120, align: 'right',
    render: (v) => <span style={{ color: v === null ? 'var(--yellow)' : v >= 0 ? 'var(--green)' : 'var(--red)', fontWeight: 600 }}>
      {v === null ? '— ⚠️' : formatINR(v)}
    </span> },
  { key: 'profitMargin', label: 'Margin',       width: 90,  align: 'right',
    render: (v) => <span style={{ color: v === null ? 'var(--yellow)' : v >= 0 ? 'var(--green)' : 'var(--red)' }}>
      {v === null ? '—' : formatPercent(v)}
    </span> },
  { key: 'hasMissingCost', label: 'Cost?',     width: 70,  align: 'center',
    render: (v) => v ? '⚠️' : '✅' },
];

export default function Dashboard() {
  const { state } = useAppContext();
  const pl = state.analysis;
  const skuData = pl.skuData;
  const profitDisplay = pl.isProfitComplete ? formatINR(pl.netProfit) : 'Incomplete';

  if (pl.totalOrders === 0) {
    return (
      <div className="page">
        <div className="page-header"><h1 className="page-title">Dashboard</h1></div>
        <div className="empty-state">
          <div className="empty-state-icon">🏠</div>
          <h3>No data loaded</h3>
          <p>Upload your reports to see the dashboard.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-header">
        <h1 className="page-title">Dashboard</h1>
        <p className="page-subtitle">
          {pl.totalOrders.toLocaleString('en-IN')} total orders ·{' '}
          {formatPercent(pl.deliveredPercent)} delivered ·{' '}
          {state.costFileInfo ? '✅ Costs loaded' : '⚠️ No costs loaded'}
        </p>
      </div>

      {/* KPI Grid */}
      <div className="kpi-grid">
        <KpiCard
          icon="💵"
          value={formatCompact(pl.settlement)}
          label="Settlement / Revenue Received"
          color="var(--accent)"
          sub={formatINR(pl.settlement)}
        />
        <KpiCard
          icon={pl.isProfitComplete && pl.netProfit >= 0 ? '📈' : '📉'}
          value={pl.isProfitComplete ? formatCompact(pl.netProfit) : 'Incomplete'}
          label={`Net Profit${pl.isProfitComplete ? ` (${formatPercent(pl.profitMargin)})` : ''}`}
          color={pl.isProfitComplete && pl.netProfit >= 0 ? 'var(--green)' : 'var(--red)'}
          sub={pl.isProfitComplete ? formatINR(pl.netProfit) : `Missing cost: ${pl.missingCostSkus.join(', ')}`}
        />
        <KpiCard
          icon="📦"
          value={pl.deliveredCount.toLocaleString('en-IN')}
          label={`Delivered (${formatPercent(pl.deliveredPercent)})`}
          color="var(--blue)"
          sub={`of ${pl.totalOrders.toLocaleString('en-IN')} total`}
        />
        <KpiCard
          icon="🔄"
          value={`${pl.rtoCount.toLocaleString('en-IN')} (${formatPercent(pl.rtoPercent)})`}
          label="RTO"
          color="var(--yellow)"
        />
        <KpiCard icon="❌" value={`${pl.cancelledCount.toLocaleString('en-IN')} (${formatPercent(pl.cancelledPercent)})`} label="Cancelled" color="var(--red)" />
        <KpiCard icon="↩️" value={`${pl.returnCount.toLocaleString('en-IN')} (${formatPercent(pl.returnPercent)})`} label="Returns" color="var(--red)" />
        <KpiCard icon="🔁" value={`${pl.exchangeCount.toLocaleString('en-IN')} (${formatPercent(pl.exchangePercent)})`} label="Exchanges" color="var(--purple)" />
        <KpiCard icon="⚠️" value={`${pl.lostCount.toLocaleString('en-IN')} (${formatPercent(pl.lostPercent)})`} label="Lost" color="var(--text-secondary)" />
        <KpiCard icon="⏳" value={pl.pendingPaymentCount.toLocaleString('en-IN')} label="Awaiting Payment" color="var(--yellow)" />
        <KpiCard
          icon="🏷️"
          value={formatINR(pl.cogs)}
          label={pl.isProfitComplete ? 'COGS' : 'COGS (incomplete)'}
          color="var(--purple)"
        />
        <KpiCard
          icon="📢"
          value={formatINR(pl.adSpend)}
          label="Ad Spend"
          color="var(--red)"
        />
        <KpiCard
          icon="📦"
          value={formatINR(pl.packaging)}
          label="Packaging Cost"
          color="var(--teal)"
        />
      </div>

      {/* Charts */}
      <div className="charts-grid">
        <OrderStatusChart statusCounts={pl.statusCounts} />
        <ProfitTrendChart analysis={pl} />
        <PaymentStatusChart counts={pl.paymentStatusCounts} />
        <PaymentMonthChart summary={pl.paymentMonthSummary} />
      </div>
      <div style={{ marginBottom: 24 }}>
        <SkuProfitChart skuData={skuData} topN={15} />
      </div>

      {/* Per-SKU table */}
      {skuData.length > 0 && (
        <div className="card">
          <div className="card-title">Per-SKU Profit Breakdown (Catalog ID)</div>
          <DataTable
            columns={SKU_COLUMNS}
            rows={skuData}
            pageSize={25}
            searchable
          />
        </div>
      )}
    </div>
  );
}
