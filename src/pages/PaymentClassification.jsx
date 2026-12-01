import React, { useState, useMemo } from 'react';
import { useAppContext } from '../state/AppContext.jsx';
import DataTable from '../components/DataTable.jsx';
import { formatINR } from '../logic/formatters.js';
import { parseAmount } from '../logic/numbers.js';
import { ORDER_STATUSES } from '../logic/orders/orderClassification.js';
import PaymentMonthTables from '../components/PaymentMonthTables.jsx';

const TABS = [
  { id: 'ALL',           label: 'All Payments' },
  { id: 'MATCHED',       label: 'Matched (Sept)' },
  { id: 'UNMATCHED_ORD', label: 'Awaiting Payment' },
  { id: 'OTHER_MONTHS',  label: 'Other Months' },
];

const PAYMENT_COLUMNS = [
  { key: 'Sub Order No',      label: 'Sub Order No',  width: 150 },
  { key: 'Live Order Status', label: 'Live Status',   width: 130 },
  { key: 'Price Type',        label: 'Price Type',    width: 160, render: (v, row) => row._priceTypes?.join(', ') || v },
  { key: 'Final Settlement Amount', label: 'Settlement', width: 130, align: 'right', render: (v) => formatINR(v) },
  { key: 'Total Sale Amount (Incl. Shipping & GST)', label: 'Sales', width: 120, align: 'right', render: (v) => formatINR(v) },
  { key: 'Payment Date',      label: 'Payment Date',  width: 130 },
  { key: '_sourceMonth',      label: 'Month',         width: 90,  align: 'center',
    render: (v, row) => row._sourceMonths?.length
      ? row._sourceMonths.map((month) => `M${month}`).join(', ')
      : v ? `M${v}` : '—' },
];

const UNMATCHED_ORDER_COLUMNS = [
  { key: 'Sub Order No',              label: 'Sub Order No',  width: 150 },
  { key: '_finalStatus',              label: 'Status',        width: 140, render: (v) => <span className={`status-badge badge-${v}`}>{v}</span> },
  { key: 'Order Date',                label: 'Order Date',    width: 120 },
  { key: 'Catalog ID',                label: 'Catalog ID',    width: 120 },
  { key: 'Supplier Discounted Price', label: 'Price',         width: 100, align: 'right', render: (v) => formatINR(v) },
];

export default function PaymentClassification() {
  const { state } = useAppContext();
  const { joinedOrders, payments, unmatchedPayments } = state;
  const [activeTab, setActiveTab] = useState('ALL');

  const matchedOrders = useMemo(() => joinedOrders.filter(o => o._hasPayment), [joinedOrders]);
  const unmatchedOrders = useMemo(() => joinedOrders.filter(
    (o) => !o._hasPayment && o._finalStatus !== ORDER_STATUSES.CANCELLED
  ), [joinedOrders]);
  const matchedPaymentKeys = useMemo(() => {
    const keys = new Set();
    for (const o of joinedOrders) {
      if (o._hasPayment) keys.add(String(o['Sub Order No'] ?? '').trim());
    }
    return keys;
  }, [joinedOrders]);

  const counts = {
    ALL: payments.length,
    MATCHED: matchedOrders.length,
    UNMATCHED_ORD: unmatchedOrders.length,
    OTHER_MONTHS: unmatchedPayments.length,
  };

  const totalSettled = payments.reduce((s, p) => s + (parseAmount(p['Final Settlement Amount']) ?? 0), 0);

  if (payments.length === 0 && unmatchedOrders.length === 0) {
    return (
      <div className="page">
        <div className="page-header">
          <h1 className="page-title">Payment Classification</h1>
        </div>
        <div className="empty-state">
          <div className="empty-state-icon">💳</div>
          <h3>No payment data loaded</h3>
          <p>Upload payment workbooks on the Upload Reports page.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-header">
        <h1 className="page-title">Payment Classification</h1>
        <p className="page-subtitle">
          {payments.length.toLocaleString('en-IN')} payment orders · {formatINR(totalSettled)} total settlement
        </p>
      </div>

      {unmatchedOrders.length > 0 && (
        <div className="alert alert-warning">
          ⏳ <strong>{unmatchedOrders.length.toLocaleString('en-IN')}</strong> orders are awaiting payment —
          payment may arrive in next month's workbook.
        </div>
      )}
      {unmatchedPayments.length > 0 && (
        <div className="alert alert-info">
          ℹ️ <strong>{unmatchedPayments.length.toLocaleString('en-IN')}</strong> payment rows belong to other months
          (not in current order file).
        </div>
      )}

      <div style={{ marginBottom: 24 }}>
        <PaymentMonthTables summary={state.analysis.paymentMonthSummary} />
      </div>

      <div className="tabs">
        {TABS.map(tab => (
          <button
            key={tab.id}
            id={`payment-tab-${tab.id.toLowerCase()}`}
            className={`tab-btn ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
            <span className="tab-badge">{counts[tab.id].toLocaleString('en-IN')}</span>
          </button>
        ))}
      </div>

      {activeTab === 'UNMATCHED_ORD' ? (
        <DataTable
          columns={UNMATCHED_ORDER_COLUMNS}
          rows={unmatchedOrders}
          pageSize={100}
          emptyMsg="All orders have payments"
          searchable
        />
      ) : (
        <DataTable
          columns={PAYMENT_COLUMNS}
          rows={
            activeTab === 'ALL'          ? payments :
            activeTab === 'MATCHED'      ? payments.filter(p => matchedPaymentKeys.has(String(p['Sub Order No'] ?? '').trim())) :
            /* OTHER_MONTHS */             unmatchedPayments
          }
          pageSize={100}
          emptyMsg="No rows in this category"
          searchable
        />
      )}
    </div>
  );
}
