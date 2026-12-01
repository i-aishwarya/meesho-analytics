import React, { useState, useMemo } from 'react';
import { useAppContext } from '../state/AppContext.jsx';
import DataTable from '../components/DataTable.jsx';
import { ORDER_STATUSES } from '../logic/orders/orderClassification.js';
import { formatINR } from '../logic/formatters.js';

const ALL_TABS = [
  { id: 'ALL',                  label: 'All Orders' },
  { id: ORDER_STATUSES.DELIVERED,    label: 'Delivered',   color: 'var(--green)' },
  { id: ORDER_STATUSES.RETURN,       label: 'Return',      color: 'var(--red)' },
  { id: ORDER_STATUSES.EXCHANGE,     label: 'Exchange',    color: 'var(--purple)' },
  { id: ORDER_STATUSES.RTO_COMPLETE, label: 'RTO Complete',color: 'var(--yellow)' },
  { id: ORDER_STATUSES.RTO_LOCKED,   label: 'RTO Locked',  color: 'var(--accent)' },
  { id: ORDER_STATUSES.CANCELLED,    label: 'Cancelled',   color: 'var(--red)' },
  { id: ORDER_STATUSES.LOST,         label: 'Lost',        color: 'var(--text-secondary)' },
  { id: ORDER_STATUSES.OTHER,        label: 'Other' },
];

function StatusBadge({ status }) {
  return <span className={`status-badge badge-${status}`}>{status.replace('_', ' ')}</span>;
}

const COLUMNS = [
  { key: 'Sub Order No',              label: 'Sub Order No',  width: 150 },
  { key: '_finalStatus',              label: 'Final Status',  width: 150,
    render: (v) => <StatusBadge status={v} /> },
  { key: '_status',                   label: 'CSV Status',    width: 130,
    render: (v) => <StatusBadge status={v} /> },
  { key: 'Order Date',                label: 'Order Date',    width: 110 },
  { key: 'Catalog ID',                label: 'Catalog ID',    width: 120 },
  { key: 'SKU',                       label: 'SKU',           width: 150 },
  { key: 'Supplier Discounted Price', label: 'Price',         width: 100, align: 'right',
    render: (v) => formatINR(v) },
  { key: '_statusConflictDetails',  label: 'Status conflict', width: 220,
    render: (v) => v || '—' },
  { key: '_hasPayment',               label: 'Payment',       width: 80, align: 'center',
    render: (v) => v ? '✅' : '⏳' },
];

export default function OrderClassification() {
  const { state } = useAppContext();
  const { joinedOrders } = state;
  const [activeTab, setActiveTab] = useState('ALL');

  const counts = useMemo(() => {
    const c = { ALL: joinedOrders.length };
    for (const o of joinedOrders) {
      c[o._finalStatus] = (c[o._finalStatus] || 0) + 1;
    }
    return c;
  }, [joinedOrders]);

  const displayRows = useMemo(() => {
    if (activeTab === 'ALL') return joinedOrders;
    return joinedOrders.filter(o => o._finalStatus === activeTab);
  }, [joinedOrders, activeTab]);

  if (joinedOrders.length === 0) {
    return (
      <div className="page">
        <div className="page-header">
          <h1 className="page-title">Order Classification</h1>
        </div>
        <div className="empty-state">
          <div className="empty-state-icon">📦</div>
          <h3>No orders loaded</h3>
          <p>Upload an order report on the Upload Reports page first.</p>
        </div>
      </div>
    );
  }

  // Reclassification summary
  const reclassifiedToReturn = joinedOrders.filter(
    o => o._status === ORDER_STATUSES.DELIVERED && o._finalStatus === ORDER_STATUSES.RETURN
  ).length;
  const reclassifiedToExchange = joinedOrders.filter(
    o => o._status === ORDER_STATUSES.DELIVERED && o._finalStatus === ORDER_STATUSES.EXCHANGE
  ).length;
  const statusConflicts = joinedOrders.filter((order) => order._statusConflict).length;

  return (
    <div className="page">
      <div className="page-header">
        <h1 className="page-title">Order Classification</h1>
        <p className="page-subtitle">
          {joinedOrders.length.toLocaleString('en-IN')} orders · Final status after payment cross-check
        </p>
      </div>

      {(reclassifiedToReturn > 0 || reclassifiedToExchange > 0) && (
        <div className="alert alert-warning">
          ⚠️ Payment cross-check reclassified <strong>{reclassifiedToReturn}</strong> DELIVERED → Return
          {reclassifiedToExchange > 0 && <> and <strong>{reclassifiedToExchange}</strong> DELIVERED → Exchange</>}.
        </div>
      )}
      {statusConflicts > 0 && (
        <div className="alert alert-warning">
          ⚠️ <strong>{statusConflicts}</strong> order/payment status conflicts are flagged in the table.
        </div>
      )}

      {state.orderDuplicates.length > 0 && (
        <div className="alert alert-info">
          ℹ️ <strong>{state.orderDuplicates.length}</strong> duplicate Sub Order No(s) were removed (kept first occurrence each).
        </div>
      )}

      <div className="tabs">
        {ALL_TABS.map(tab => {
          const count = counts[tab.id] || 0;
          if (count === 0 && tab.id !== 'ALL') return null;
          return (
            <button
              key={tab.id}
              id={`tab-${tab.id.toLowerCase()}`}
              className={`tab-btn ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
              <span className="tab-badge">{count.toLocaleString('en-IN')}</span>
            </button>
          );
        })}
      </div>

      <DataTable
        columns={COLUMNS}
        rows={displayRows}
        pageSize={100}
        emptyMsg="No orders in this category"
        searchable
      />
    </div>
  );
}
