import React, { useState } from 'react';
import { useAppContext } from '../state/AppContext.jsx';
import { formatINR, formatPercent } from '../logic/formatters.js';
import PaymentMonthTables from '../components/PaymentMonthTables.jsx';

export default function ReportsExport() {
  const { state } = useAppContext();
  const { joinedOrders } = state;
  const [exporting, setExporting] = useState('');

  const pl = state.analysis;
  const skuData = pl.skuData;
  const paymentMonthSummary = pl.paymentMonthSummary;
  const profitDisplay = pl.isProfitComplete ? formatINR(pl.netProfit) : 'Incomplete';

  const exportPLExcel = async () => {
    setExporting('pl-xlsx');
    const XLSX = await import('xlsx');
    const plRows = [
      ['Meesho Profit & Loss Statement'],
      [],
      ['Category', 'Amount (₹)'],
      ['Sales', pl.settlementBreakdown.sales],
      ['Sales returned', pl.settlementBreakdown.salesReturned],
      ['Shipping', pl.settlementBreakdown.shipping],
      ['Return shipping', pl.settlementBreakdown.returnShipping],
      ['TCS / TDS', pl.settlementBreakdown.tcsTds],
      ['Payment recoveries / compensation / claims', pl.settlementBreakdown.recoveryCompensation],
      ['Affiliate fees', pl.settlementBreakdown.affiliateFees],
      ['Other settlement adjustments', pl.settlementBreakdown.otherAdjustments],
      ['Settlement total', pl.settlement],
      ['COGS', -pl.cogs],
      ['Pending delivered COGS (not included)', pl.pendingCogs],
      ['Packaging', -pl.packaging],
      ['Ad Spend', -pl.adSpend],
      ['Excluded (other months): ads', pl.excludedAdsCost],
      ['Excluded (other months): recoveries', pl.excludedRecoveryTotal],
      ['Compensation / Recovery sheet adjustment', pl.recoveryTotal],
      [],
      ['Net Profit', pl.isProfitComplete ? pl.netProfit : 'Incomplete'],
      ['Profit Margin', pl.isProfitComplete ? `${pl.profitMargin.toFixed(2)}%` : 'Incomplete'],
      [],
      ['Delivered Orders', pl.deliveredCount],
      ['Total Orders', pl.totalOrders],
      ['Missing Cost SKUs', pl.missingCostSkus.join(', ')],
    ];
    const ws = XLSX.utils.aoa_to_sheet(plRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'P&L');

    // SKU sheet
    const skuRows = [
      ['Catalog ID', 'SKU', 'Orders', 'Settlement', 'COGS', 'Packaging', 'Net Profit', 'Margin %', 'Missing Cost?'],
      ...skuData.map(s => [
        s.catalogId, s.sku, s.orderCount, s.settlement,
        s.hasMissingCost ? '—' : s.cogs,
        s.packaging,
        s.netProfit ?? '—', s.profitMargin === null ? '—' : s.profitMargin.toFixed(2),
        s.hasMissingCost ? 'Yes' : 'No',
      ]),
    ];
    const ws2 = XLSX.utils.aoa_to_sheet(skuRows);
    XLSX.utils.book_append_sheet(wb, ws2, 'Per-SKU');

    // Orders sheet
    const orderRows = [
      ['Sub Order No', 'Final Status', 'Order Date', 'Catalog ID', 'SKU', 'Quantity', 'Final Settlement Amount', 'Has Payment', 'Status Conflict'],
      ...joinedOrders.map(o => [
        o['Sub Order No'], o._finalStatus, o['Order Date'], o['Catalog ID'], o['SKU'], o.Quantity,
        o._payment?.['Final Settlement Amount'] ?? '', o._hasPayment ? 'Yes' : 'No', o._statusConflictDetails,
      ]),
    ];
    const ws3 = XLSX.utils.aoa_to_sheet(orderRows);
    XLSX.utils.book_append_sheet(wb, ws3, 'All Orders');

    const paymentMonthRows = paymentMonthSummary.rows;
    const paymentMonthSheetRows = [
      ['Payments by month'],
      ['Payment month', 'Orders paid', 'Sales', 'Sales returned', 'Shipping + Return shipping', 'TCS / TDS', 'Recoveries', 'Settlement paid', '% of total'],
      ...paymentMonthRows.map((row) => [
        row.month, row.ordersPaid, row.sales, row.salesReturned, row.shippingAndReturnShipping,
        row.tcsTds, row.recoveries, row.settlement, row.percentOfTotal,
      ]),
      [
        'Total (unique orders)', paymentMonthSummary.totalOrdersPaid,
        paymentMonthRows.reduce((sum, row) => sum + row.sales, 0),
        paymentMonthRows.reduce((sum, row) => sum + row.salesReturned, 0),
        paymentMonthRows.reduce((sum, row) => sum + row.shippingAndReturnShipping, 0),
        paymentMonthRows.reduce((sum, row) => sum + row.tcsTds, 0),
        paymentMonthRows.reduce((sum, row) => sum + row.recoveries, 0),
        pl.settlement, paymentMonthSummary.settlementTotal !== 0 ? 100 : 0,
      ],
      [],
      ['Monthly counts include an order in each month it was paid; the total counts unique orders.'],
      [],
      ['Ads and recovery by payment month'],
      ['Payment month', 'Ads cost', 'Compensation / Recovery sheet total', 'Cash received after ads and recovery'],
      ...paymentMonthRows.map((row) => [
        row.month, row.adsCost, row.recoverySheetTotal, row.cashReceivedAfterAdsAndRecovery,
      ]),
      [
        'Total', paymentMonthSummary.totalAdsCost, paymentMonthSummary.totalRecoverySheet,
        paymentMonthSummary.totalCashReceivedAfterAdsAndRecovery,
      ],
    ];
    const ws4 = XLSX.utils.aoa_to_sheet(paymentMonthSheetRows);
    XLSX.utils.book_append_sheet(wb, ws4, 'Payments by Month');

    XLSX.writeFile(wb, 'meesho-profit-report.xlsx');
    setExporting('');
  };

  const exportPLPdf = async () => {
    setExporting('pl-pdf');
    const { default: jsPDF } = await import('jspdf');
    const { default: autoTable } = await import('jspdf-autotable');

    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text('Meesho Profit & Loss Statement', 14, 20);
    doc.setFontSize(11);
    doc.text(`Generated: ${new Date().toLocaleDateString('en-IN')}`, 14, 28);

    autoTable(doc, {
      startY: 36,
      head: [['Item', 'Amount']],
      body: [
        ['Settlement', formatINR(pl.settlement)],
        ['Affiliate fees', formatINR(pl.settlementBreakdown.affiliateFees)],
        ['COGS', `−${formatINR(pl.cogs)}`],
        ['Packaging', `−${formatINR(pl.packaging)}`],
        ['Ad Spend', `−${formatINR(pl.adSpend)}`],
        [`Excluded (other months): ads ${formatINR(pl.excludedAdsCost)}, recoveries ${formatINR(pl.excludedRecoveryTotal)}`, ''],
        ['Compensation / Recovery adjustment', formatINR(pl.recoveryTotal)],
        ['', ''],
        ['Net Profit', profitDisplay],
        ['Profit Margin', pl.isProfitComplete ? formatPercent(pl.profitMargin) : 'Incomplete'],
        ['Delivered Orders', pl.deliveredCount.toLocaleString('en-IN')],
        ['Total Orders', pl.totalOrders.toLocaleString('en-IN')],
      ],
      styles: { fontSize: 11 },
      headStyles: { fillColor: [249, 115, 22] },
    });

    if (skuData.length > 0) {
      doc.addPage();
      doc.setFontSize(14);
      doc.text('Per-SKU Profit Breakdown', 14, 20);
      autoTable(doc, {
        startY: 28,
        head: [['Catalog ID', 'Orders', 'Settlement', 'Net Profit', 'Margin']],
        body: skuData.slice(0, 50).map(s => [
          s.catalogId,
          s.orderCount,
          formatINR(s.revenue),
          s.netProfit === null ? '— ⚠️' : formatINR(s.netProfit),
          s.profitMargin === null ? '—' : formatPercent(s.profitMargin),
        ]),
        styles: { fontSize: 9 },
        headStyles: { fillColor: [249, 115, 22] },
      });
    }

    doc.addPage('a4', 'landscape');
    doc.setFontSize(14);
    doc.text('Payments by Month', 14, 20);
    doc.setFontSize(9);
    doc.text('Monthly counts include an order in each month it was paid; the total counts unique orders.', 14, 27);
    autoTable(doc, {
      startY: 33,
      head: [[
        'Payment month', 'Orders paid', 'Sales', 'Sales returned',
        'Shipping + Return shipping', 'TCS / TDS', 'Recoveries', 'Settlement paid', '% of total',
      ]],
      body: [
        ...paymentMonthSummary.rows.map((row) => [
          row.month, row.ordersPaid.toLocaleString('en-IN'), formatINR(row.sales),
          formatINR(row.salesReturned), formatINR(row.shippingAndReturnShipping),
          formatINR(row.tcsTds), formatINR(row.recoveries), formatINR(row.settlement),
          formatPercent(row.percentOfTotal),
        ]),
        [
          'Total (unique orders)', paymentMonthSummary.totalOrdersPaid.toLocaleString('en-IN'),
          formatINR(paymentMonthSummary.rows.reduce((sum, row) => sum + row.sales, 0)),
          formatINR(paymentMonthSummary.rows.reduce((sum, row) => sum + row.salesReturned, 0)),
          formatINR(paymentMonthSummary.rows.reduce((sum, row) => sum + row.shippingAndReturnShipping, 0)),
          formatINR(paymentMonthSummary.rows.reduce((sum, row) => sum + row.tcsTds, 0)),
          formatINR(paymentMonthSummary.rows.reduce((sum, row) => sum + row.recoveries, 0)),
          formatINR(pl.settlement), formatPercent(paymentMonthSummary.settlementTotal !== 0 ? 100 : 0),
        ],
      ],
      styles: { fontSize: 7 },
      headStyles: { fillColor: [249, 115, 22] },
    });

    doc.addPage('a4', 'landscape');
    doc.setFontSize(14);
    doc.text('Ads and Recovery by Payment Month', 14, 20);
    autoTable(doc, {
      startY: 28,
      head: [['Payment month', 'Ads cost', 'Compensation / Recovery sheet total', 'Cash received after ads and recovery']],
      body: [
        ...paymentMonthSummary.rows.map((row) => [
          row.month, formatINR(row.adsCost), formatINR(row.recoverySheetTotal),
          formatINR(row.cashReceivedAfterAdsAndRecovery),
        ]),
        [
          'Total', formatINR(paymentMonthSummary.totalAdsCost),
          formatINR(paymentMonthSummary.totalRecoverySheet),
          formatINR(paymentMonthSummary.totalCashReceivedAfterAdsAndRecovery),
        ],
      ],
      styles: { fontSize: 9 },
      headStyles: { fillColor: [249, 115, 22] },
    });

    doc.save('meesho-profit-report.pdf');
    setExporting('');
  };

  if (joinedOrders.length === 0) {
    return (
      <div className="page">
        <div className="page-header"><h1 className="page-title">Export Reports</h1></div>
        <div className="empty-state">
          <div className="empty-state-icon">📤</div>
          <h3>No data to export</h3>
          <p>Upload and process your files first.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-header">
        <h1 className="page-title">Export Reports</h1>
        <p className="page-subtitle">Download P&amp;L and order data in Excel or PDF format</p>
      </div>

      <div className="section-grid">
        <div className="card">
          <div className="card-title">📊 Excel Export (.xlsx)</div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 20 }}>
            4 sheets: P&amp;L summary, per-SKU breakdown, all orders, and payments by payment month.
          </p>
          <button
            id="export-excel-btn"
            className="btn btn-primary"
            onClick={exportPLExcel}
            disabled={exporting === 'pl-xlsx'}
          >
            {exporting === 'pl-xlsx' ? <><span className="spinner" /> Generating…</> : '📥 Download Excel'}
          </button>
        </div>

        <div className="card">
          <div className="card-title">📄 PDF Export</div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 20 }}>
            P&amp;L statement + top 50 SKUs. Formatted for printing or sharing.
          </p>
          <button
            id="export-pdf-btn"
            className="btn btn-secondary"
            onClick={exportPLPdf}
            disabled={exporting === 'pl-pdf'}
          >
            {exporting === 'pl-pdf' ? <><span className="spinner" /> Generating…</> : '📄 Download PDF'}
          </button>
        </div>
      </div>

      {/* Quick summary */}
      <PaymentMonthTables summary={paymentMonthSummary} />
      <div className="card">
        <div className="card-title">Export Preview</div>
        <div className="pl-table">
          <div className="pl-row"><span className="pl-label">Settlement</span><span className="pl-value">{formatINR(pl.settlement)}</span></div>
          <div className="pl-row"><span className="pl-label">Affiliate fees</span><span className="pl-value">{formatINR(pl.settlementBreakdown.affiliateFees)}</span></div>
          <div className="pl-row"><span className="pl-label">COGS</span><span className="pl-value">−{formatINR(pl.cogs)}</span></div>
          <div className="pl-row"><span className="pl-label">Packaging</span><span className="pl-value">−{formatINR(pl.packaging)}</span></div>
          <div className="pl-row"><span className="pl-label">Ad Spend</span><span className="pl-value">−{formatINR(pl.adSpend)}</span></div>
          <div className="payment-month-note">Excluded (other months): ads {formatINR(pl.excludedAdsCost)}, recoveries {formatINR(pl.excludedRecoveryTotal)}</div>
          <div className="pl-row"><span className="pl-label">Compensation / Recovery sheet adjustment</span><span className="pl-value">{formatINR(pl.recoveryTotal)}</span></div>
          <hr className="pl-divider" />
          <div className="pl-row total">
            <span className="pl-label">Net Profit</span>
            <span className={`pl-value ${pl.isProfitComplete && pl.netProfit >= 0 ? 'positive' : 'negative'}`}>{profitDisplay}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
