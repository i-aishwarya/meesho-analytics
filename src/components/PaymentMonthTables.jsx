import React from 'react';
import { formatINR, formatPercent } from '../logic/formatters.js';

function PaymentMonthRows({ rows, summary }) {
  return (
    <>
      {rows.map((row) => (
        <tr key={row.key}>
          <td>{row.month}</td>
          <td className="payment-month-number">{row.ordersPaid.toLocaleString('en-IN')}</td>
          <td className="payment-month-number">{formatINR(row.sales)}</td>
          <td className="payment-month-number">{formatINR(row.salesReturned)}</td>
          <td className="payment-month-number">{formatINR(row.shippingAndReturnShipping)}</td>
          <td className="payment-month-number">{formatINR(row.tcsTds)}</td>
          <td className="payment-month-number">{formatINR(row.recoveries)}</td>
          <td className="payment-month-number">{formatINR(row.settlement)}</td>
          <td className="payment-month-number">{formatPercent(row.percentOfTotal, 1)}</td>
        </tr>
      ))}
      <tr className="payment-month-total-row">
        <td>Total</td>
        <td className="payment-month-number">{summary.totalOrdersPaid.toLocaleString('en-IN')}</td>
        <td className="payment-month-number">{formatINR(rows.reduce((sum, row) => sum + row.sales, 0))}</td>
        <td className="payment-month-number">{formatINR(rows.reduce((sum, row) => sum + row.salesReturned, 0))}</td>
        <td className="payment-month-number">{formatINR(rows.reduce((sum, row) => sum + row.shippingAndReturnShipping, 0))}</td>
        <td className="payment-month-number">{formatINR(rows.reduce((sum, row) => sum + row.tcsTds, 0))}</td>
        <td className="payment-month-number">{formatINR(rows.reduce((sum, row) => sum + row.recoveries, 0))}</td>
        <td className="payment-month-number">{formatINR(summary.settlementTotal)}</td>
        <td className="payment-month-number">{formatPercent(summary.settlementTotal !== 0 ? 100 : 0, 1)}</td>
      </tr>
    </>
  );
}

export default function PaymentMonthTables({ summary }) {
  const rows = summary?.rows ?? [];
  if (rows.length === 0) return null;

  return (
    <div className="card payment-month-tables">
      <div className="card-title">Payments by month</div>
      <p className="payment-month-note">
        Monthly counts include an order in each month it was paid; the total counts unique orders.
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Payment month</th>
              <th>Orders paid</th>
              <th>Sales</th>
              <th>Sales returned</th>
              <th>Shipping + Return shipping</th>
              <th>TCS / TDS</th>
              <th>Recoveries</th>
              <th>Settlement paid</th>
              <th>% of total</th>
            </tr>
          </thead>
          <tbody><PaymentMonthRows rows={rows} summary={summary} /></tbody>
        </table>
      </div>

      <div className="card-title payment-month-expenses-title">Ads and recovery by payment month</div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Payment month</th>
              <th>Ads cost</th>
              <th>Compensation / Recovery sheet total</th>
              <th>Cash received after ads and recovery</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <td>{row.month}</td>
                <td className="payment-month-number">{formatINR(row.adsCost)}</td>
                <td className="payment-month-number">{formatINR(row.recoverySheetTotal)}</td>
                <td className="payment-month-number">{formatINR(row.cashReceivedAfterAdsAndRecovery)}</td>
              </tr>
            ))}
            <tr className="payment-month-total-row">
              <td>Total</td>
              <td className="payment-month-number">{formatINR(summary.totalAdsCost)}</td>
              <td className="payment-month-number">{formatINR(summary.totalRecoverySheet)}</td>
              <td className="payment-month-number">{formatINR(summary.totalCashReceivedAfterAdsAndRecovery)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
