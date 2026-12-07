import React, { useState } from 'react';
import { useAppContext } from '../state/AppContext.jsx';
import FileDropzone from '../components/FileDropzone.jsx';
import { parseOrderCsv } from '../logic/reportParsing.js';
import { parsePaymentWorkbook } from '../logic/reportParsing.js';
import { mergePaymentWorkbooks } from '../logic/payments/paymentParsing.js';
import { parseAdsCost, parseRecovery } from '../logic/payments/otherPayments.js';
import { validateOrderColumns } from '../logic/orders/orderValidation.js';
import { deduplicateOrders } from '../logic/orders/dedupe.js';
import { classifyOrders, ORDER_STATUSES } from '../logic/orders/orderClassification.js';
import { reconcileOrders } from '../logic/payments/paymentReconciliation.js';
import { getMonthKey } from '../logic/payments/paymentMonth.js';

export default function UploadReports() {
  const { state, dispatch } = useAppContext();

  const [orderFile, setOrderFile] = useState(null);
  const [payFile1, setPayFile1] = useState(null);
  const [payFile2, setPayFile2] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [log, setLog] = useState([]);
  const [done, setDone] = useState(false);

  const addLog = (msg, type = 'info') => setLog(prev => [...prev, { msg, type }]);

  const canProcess = orderFile !== null;

  const handleProcess = async () => {
    setProcessing(true);
    setLog([]);
    setDone(false);
    dispatch({ type: 'CLEAR_MESSAGES' });

    try {
      // 1. Parse order CSV
      addLog(`Parsing order file: ${orderFile.name}…`);
      const { headers, rows: rawRows } = await parseOrderCsv(orderFile);
      const isFormulaRow = (row) => Object.values(row).some(
        (value) => String(value ?? '').trim().startsWith('=')
      );
      const formulaRows = rawRows.filter(isFormulaRow);
      const missingOrderIds = rawRows.filter(
        (row) => !isFormulaRow(row) && !String(row['Sub Order No'] ?? '').trim()
      );

      const validation = validateOrderColumns(headers);
      if (!validation.valid) {
        addLog(`  ⚠ Missing columns: ${validation.missingColumns.join(', ')}`, 'warn');
        dispatch({ type: 'ADD_WARNING', payload: `Missing columns: ${validation.missingColumns.join(', ')}` });
      }

      // 2. Deduplicate
      const rowsWithIds = rawRows.filter(
        (row) => !isFormulaRow(row) && String(row['Sub Order No'] ?? '').trim()
      );
      const { uniqueRows, duplicates } = deduplicateOrders(rowsWithIds);
      const orderSkippedRows = [
        ...formulaRows.map((row) => ({
          id: String(row['Sub Order No'] ?? '').trim(),
          reason: 'Formula row',
        })),
        ...missingOrderIds.map((row) => ({
          id: String(row['Sub Order No'] ?? '').trim(),
          reason: 'Missing Sub Order No',
        })),
        ...duplicates.map((row) => ({
          id: String(row['Sub Order No'] ?? '').trim(),
          reason: 'Duplicate Sub Order No (kept first occurrence)',
        })),
      ];
      const orderDiagnostics = {
        name: orderFile.name,
        rowsRead: rawRows.length,
        skippedRows: orderSkippedRows,
      };
      addLog(`  → ${orderDiagnostics.rowsRead} rows read, ${orderSkippedRows.length} skipped`);
      if (duplicates.length > 0) {
        addLog(`  ⚠ ${duplicates.length} duplicate Sub Order No(s) removed (kept first occurrence)`, 'warn');
      }
      if (missingOrderIds.length > 0) {
        addLog(`  ⚠ ${missingOrderIds.length} row(s) skipped without a Sub Order No`, 'warn');
      }
      addLog(`  ✓ ${uniqueRows.length} unique orders`, 'success');

      // 3. Classify orders
      const classifiedOrders = classifyOrders(uniqueRows);

      // 4. Parse payment files
      let mergedPayments = [];
      let paymentTransactions = [];
      let adsCost = [];
      let recovery = [];
      let paymentDiagnostics = [];

      const payFiles = [payFile1, payFile2].filter(Boolean);
      if (payFiles.length > 0) {
        addLog(`Parsing ${payFiles.length} payment file(s)…`);
        const workbooks = [];
        for (const f of payFiles) {
          addLog(`  → ${f.name}`);
          const wb = await parsePaymentWorkbook(f);
          workbooks.push(wb);

          if (wb.adsCostSheet) {
            const rows = parseAdsCost(wb.adsCostSheet)
              .map((row) => ({ ...row, _sourceMonth: workbooks.length }));
            adsCost.push(...rows);
            if (rows.length > 0) addLog(`  → ${rows.length} Ads Cost row(s) loaded`, 'success');
          }
          if (wb.recoverySheet) {
            const rows = parseRecovery(wb.recoverySheet)
              .map((row) => ({ ...row, _sourceMonth: workbooks.length }));
            recovery.push(...rows);
            if (rows.length > 0) addLog(`  → ${rows.length} Recovery row(s) loaded`, 'success');
          }
        }

        const { rows, transactions, fileDiagnostics } = mergePaymentWorkbooks(workbooks);
        mergedPayments = rows;
        paymentTransactions = transactions;
        paymentDiagnostics = fileDiagnostics.map((diagnostic, index) => ({
          ...diagnostic,
          name: payFiles[index].name,
        }));
        paymentDiagnostics.forEach((diagnostic) => {
          addLog(`  → ${diagnostic.name}: ${diagnostic.rowsRead} rows read, ${diagnostic.skippedRows.length} skipped`);
        });
        addLog(`  ✓ ${mergedPayments.length} unique payment rows (after merging & summing)`, 'success');
      } else {
        addLog('  (No payment files uploaded — reconciliation skipped)', 'warn');
      }

      // 5. Reconcile
      addLog('Reconciling orders with payments…');
      const { joinedOrders, unmatchedPayments } = reconcileOrders(classifiedOrders, mergedPayments);
      const matched = joinedOrders.filter(o => o._hasPayment).length;
      const pending = joinedOrders.filter(
        (order) => !order._hasPayment && order._finalStatus !== ORDER_STATUSES.CANCELLED
      ).length;
      addLog(`  ✓ ${matched} matched · ${pending} awaiting payment · ${unmatchedPayments.length} payments from other months`, 'success');

      // 6. Dispatch to context
      dispatch({
        type: 'SET_REPORT_DATA',
        payload: {
          orders: uniqueRows,
          duplicates,
          payments: mergedPayments,
          paymentTransactions,
          unmatchedPayments,
          adsCost,
          recovery,
          joinedOrders,
          selectedOrderMonth: Array.from(new Set(
            uniqueRows.map((row) => getMonthKey(row['Order Date'])).filter(Boolean)
          )).sort().slice(-1)[0] || null,
          rowDiagnostics: {
            order: orderDiagnostics,
            payments: paymentDiagnostics,
          },
          orderFile: { name: orderFile.name, rowCount: uniqueRows.length },
          paymentFiles: payFiles.map((f, i) => ({ name: f.name, month: i + 1 })),
        },
      });

      addLog('✅ All done! Navigate to Order Classification to review.', 'success');
      setDone(true);
    } catch (err) {
      addLog(`❌ Error: ${err.message}`, 'error');
      dispatch({ type: 'ADD_ERROR', payload: err.message });
      console.error(err);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <h1 className="page-title">Upload Reports</h1>
        <p className="page-subtitle">Upload 1 order CSV and up to 2 monthly payment workbooks (XLSX)</p>
      </div>

      <div className="alert alert-info">
        ℹ️ <strong>Order file:</strong> Meesho order CSV with <code>Sub Order No</code>, <code>Order Date</code>, <code>Reason for Credit Entry</code>, <code>Catalog ID</code>, and <code>Quantity</code> columns.
      </div>

      <div className="upload-grid" style={{ gridTemplateColumns: '1fr 1fr 1fr', marginBottom: 24 }}>
        <div>
          <div className="upload-section-title">📦 Order Report (1 file)</div>
          <FileDropzone
            id="order-file-input"
            label="Drop order CSV here"
            hint="Accepts .csv"
            accept=".csv"
            file={orderFile}
            onFile={setOrderFile}
          />
        </div>
        <div>
          <div className="upload-section-title">💳 Payment Workbook — Month 1</div>
          <FileDropzone
            id="payment-file-1-input"
            label="Drop payment XLSX here"
            hint="Accepts .xlsx"
            accept=".xlsx"
            file={payFile1}
            onFile={setPayFile1}
          />
        </div>
        <div>
          <div className="upload-section-title">💳 Payment Workbook — Month 2 (optional)</div>
          <FileDropzone
            id="payment-file-2-input"
            label="Drop second payment XLSX"
            hint="Optional · Accepts .xlsx"
            accept=".xlsx"
            file={payFile2}
            onFile={setPayFile2}
          />
        </div>
      </div>

      <div style={{ display: 'flex', gap: 12, marginBottom: 24 }}>
        <button
          id="process-files-btn"
          className="btn btn-primary btn-lg"
          onClick={handleProcess}
          disabled={!canProcess || processing}
        >
          {processing ? <><span className="spinner" /> Processing…</> : '⚡ Process Files'}
        </button>
        {done && (
          <div className="alert alert-success" style={{ margin: 0, flex: 1 }}>
            ✅ Files processed successfully! Use the sidebar to navigate.
          </div>
        )}
      </div>

      {log.length > 0 && (
        <div className="card">
          <div className="card-title">Processing Log</div>
          <div style={{ fontFamily: 'monospace', fontSize: 13, display: 'flex', flexDirection: 'column', gap: 4 }}>
            {log.map((entry, i) => (
              <div
                key={i}
                style={{
                  color: entry.type === 'error' ? 'var(--red)' :
                         entry.type === 'warn'  ? 'var(--yellow)' :
                         entry.type === 'success' ? 'var(--green)' : 'var(--text-secondary)',
                }}
              >
                {entry.msg}
              </div>
            ))}
          </div>
        </div>
      )}
      {state.rowDiagnostics && (
        <div className="card">
          <div className="card-title">Upload Row Details</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[state.rowDiagnostics.order, ...state.rowDiagnostics.payments].map((file) => (
              <details key={file.name}>
                <summary>{file.name}: {file.rowsRead} rows read, {file.skippedRows.length} skipped</summary>
                {file.skippedRows.length > 0 ? (
                  <ul>
                    {file.skippedRows.map((row, index) => (
                      <li key={`${row.id}-${index}`}>
                        {row.id || '(no ID)'}: {row.reason}
                      </li>
                    ))}
                  </ul>
                ) : <p>No rows skipped.</p>}
              </details>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
