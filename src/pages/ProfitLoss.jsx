import React from 'react';
import { useAppContext } from '../state/AppContext.jsx';
import { formatINR, formatPercent } from '../logic/formatters.js';

function PlRow({ label, value, indent, divider, isTotalRow, positive, negative, sub }) {
  if (divider) return <hr className="pl-divider" />;
  return (
    <div className={`pl-row ${isTotalRow ? 'total' : ''} ${indent ? 'pl-indent' : ''}`}>
      <span className="pl-label">{label}{sub && <span style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)' }}>{sub}</span>}</span>
      <span className={`pl-value ${positive ? 'positive' : ''} ${negative ? 'negative' : ''}`}>
        {value}
      </span>
    </div>
  );
}

export default function ProfitLoss() {
  const { state, dispatch } = useAppContext();
  const { packagingConfig } = state;
  const pl = state.analysis;

  const hasCosts = state.costFileInfo !== null;
  const profitDisplay = pl.isProfitComplete ? formatINR(pl.netProfit) : 'Incomplete';

  if (pl.totalOrders === 0) {
    return (
      <div className="page">
        <div className="page-header"><h1 className="page-title">Profit &amp; Loss</h1></div>
        <div className="empty-state">
          <div className="empty-state-icon">📊</div>
          <h3>No data loaded</h3>
          <p>Upload your order and payment files first.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-header">
        <h1 className="page-title">Profit &amp; Loss Statement</h1>
        <p className="page-subtitle">
          Settlement from {pl.matchedOrderCount.toLocaleString('en-IN')} matched orders
        </p>
      </div>

      {pl.orderMonths.length > 0 && (
        <div className="card" style={{ marginBottom: 20 }}>
          <label htmlFor="order-month-select">Order month </label>
          <select
            id="order-month-select"
            value={pl.selectedOrderMonth}
            onChange={(event) => dispatch({ type: 'SET_ORDER_MONTH', payload: event.target.value })}
          >
            {pl.orderMonths.map((month) => (
              <option key={month} value={month}>
                {new Intl.DateTimeFormat('en-IN', {
                  month: 'long',
                  year: 'numeric',
                  timeZone: 'UTC',
                }).format(new Date(`${month}-01T00:00:00Z`))}
              </option>
            ))}
          </select>
        </div>
      )}

      {!hasCosts && (
        <div className="alert alert-warning">
          ⚠️ No product costs loaded. Profit is incomplete until product costs are added on the Expenses page.
        </div>
      )}
      {pl.missingCostSkus.length > 0 && (
        <div className="alert alert-warning">
          ⚠️ Profit is incomplete. Missing cost for: <strong>{pl.missingCostSkus.join(', ')}</strong>
        </div>
      )}

      <div className="section-grid">
        <div className="card" style={{ gridColumn: '1 / -1' }}>
          <PlRow label="Settlement breakdown" value="" />
          <PlRow label="Sales" value={formatINR(pl.settlementBreakdown.sales)} indent />
          <PlRow label="Sales returned" value={formatINR(pl.settlementBreakdown.salesReturned)} indent />
          <PlRow label="Shipping" value={formatINR(pl.settlementBreakdown.shipping)} indent />
          <PlRow label="Return shipping" value={formatINR(pl.settlementBreakdown.returnShipping)} indent />
          <PlRow label="TCS / TDS" value={formatINR(pl.settlementBreakdown.tcsTds)} indent />
          <PlRow label="Recoveries / Compensation / Claims" value={formatINR(pl.settlementBreakdown.recoveryCompensation)} indent />
          <PlRow label="Affiliate fees" value={formatINR(pl.settlementBreakdown.affiliateFees)} indent />
          <PlRow label="Other settlement adjustments" value={formatINR(pl.settlementBreakdown.otherAdjustments)} indent />
          <PlRow label="Revenue / settlement total" value={formatINR(pl.settlement)} isTotalRow />

          <PlRow divider />

          <PlRow label="Expenses" value="" />
          <PlRow label="Cost of Goods Sold (paid delivered / exchange)" value={`−${formatINR(pl.cogs)}`} indent negative={pl.cogs > 0}
            sub={pl.missingCostSkus.length > 0 ? `${pl.missingCostSkus.length} SKUs missing cost` : hasCosts ? 'Costs matched' : 'No cost file loaded'} />
          {pl.pendingCogs > 0 && (
            <PlRow label="Pending delivered COGS (not included)" value={formatINR(pl.pendingCogs)} indent
              sub={`${pl.pendingDeliveredCount.toLocaleString('en-IN')} delivered orders are still unpaid`} />
          )}
          <PlRow label="Packaging" value={`−${formatINR(pl.packaging)}`} indent negative={pl.packaging > 0}
            sub={packagingConfig?.mode === 'per-parcel'
              ? `₹${packagingConfig.value || 0}/parcel × ${pl.packagingOrderCount} paid dispatched orders`
              : packagingConfig?.mode === 'monthly' ? 'Monthly flat cost' : 'Not set'} />
          <PlRow label="Ad Spend" value={`−${formatINR(pl.adSpend)}`} indent negative={pl.adSpend > 0}
            sub={`${pl.adSpendRowCount} Ads Cost row(s)`} />
          <div className="payment-month-note">
            Excluded (other months): ads {formatINR(pl.excludedAdsCost)}, recoveries {formatINR(pl.excludedRecoveryTotal)}
          </div>
          {pl.recoveryTotal !== 0 && (
            <PlRow
              label="Compensation / Recovery sheet adjustment"
              value={formatINR(pl.recoveryTotal)}
              indent
              positive={pl.recoveryTotal > 0}
              negative={pl.recoveryTotal < 0}
              sub={`${pl.recoveryRowCount} Compensation & Recovery row(s)`}
            />
          )}

          <PlRow divider />

          <PlRow
            label="💰 Net Profit"
            value={profitDisplay}
            isTotalRow
            positive={pl.isProfitComplete && pl.netProfit >= 0}
            negative={pl.isProfitComplete && pl.netProfit < 0}
            sub={pl.isProfitComplete ? `Margin: ${formatPercent(pl.profitMargin)}` : 'Upload costs for every paid delivered or exchange SKU to complete profit'}
          />
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="kpi-grid" style={{ marginTop: 24 }}>
        <div className="kpi-card" style={{ '--kpi-color': 'var(--blue)' }}>
          <span className="kpi-icon">🛒</span>
          <div className="kpi-value">{pl.totalOrders.toLocaleString('en-IN')}</div>
          <div className="kpi-label">Total Orders</div>
        </div>
        <div className="kpi-card" style={{ '--kpi-color': 'var(--green)' }}>
          <span className="kpi-icon">📦</span>
          <div className="kpi-value">{pl.deliveredCount.toLocaleString('en-IN')}</div>
          <div className="kpi-label">Delivered</div>
        </div>
        <div className="kpi-card" style={{ '--kpi-color': 'var(--accent)' }}>
          <span className="kpi-icon">💵</span>
          <div className="kpi-value">{formatINR(pl.settlement)}</div>
          <div className="kpi-label">Settlement / Revenue Received</div>
        </div>
        <div className="kpi-card" style={{ '--kpi-color': pl.isProfitComplete && pl.netProfit >= 0 ? 'var(--green)' : 'var(--red)' }}>
          <span className="kpi-icon">{pl.isProfitComplete && pl.netProfit >= 0 ? '📈' : '📉'}</span>
          <div className="kpi-value" style={{ color: pl.isProfitComplete && pl.netProfit >= 0 ? 'var(--green)' : 'var(--red)' }}>
            {profitDisplay}
          </div>
          <div className="kpi-label">Net Profit{pl.isProfitComplete ? ` (${formatPercent(pl.profitMargin)})` : ''}</div>
        </div>
      </div>
    </div>
  );
}
