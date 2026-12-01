import React, { useState } from 'react';
import { useAppContext } from '../state/AppContext.jsx';
import FileDropzone from '../components/FileDropzone.jsx';
import ColumnMapper from '../components/ColumnMapper.jsx';
import { parseCostFile } from '../logic/reportParsing.js';
import { buildCostMap, getCost, normalizeSku } from '../logic/costs/productCosts.js';
import { formatINR } from '../logic/formatters.js';
import { parseAmount } from '../logic/numbers.js';

export default function ExpenseManagement() {
  const { state, dispatch } = useAppContext();
  const [costFile, setCostFile] = useState(null);
  const [costLoading, setCostLoading] = useState(false);
  const [costLog, setCostLog] = useState('');
  const [costRows, setCostRows] = useState([]);
  const [costHeaders, setCostHeaders] = useState([]);
  const [costMapping, setCostMapping] = useState({ skuCol: null, catalogCol: null, costCol: null });

  const applyCostMapping = (rows, headers, mapping, fileName) => {
    const { costMap, skuCol, catalogCol, costCol } = buildCostMap(rows, headers, mapping);
    if (!costCol) {
      setCostLog('⚠️ No cost column mapped. Select a cost column to load product costs.');
    } else {
      setCostLog(`✓ Loaded ${rows.length} cost-file rows · SKU col: "${skuCol || 'not found'}" · Catalog ID col: "${catalogCol || 'not found'}" · Cost col: "${costCol || 'not found'}"`);
    }
    dispatch({
      type: 'SET_PRODUCT_COSTS',
      payload: {
        costMap,
        info: {
          name: fileName,
          rowCount: rows.length,
          skuCol,
          catalogCol,
          costCol,
          headers,
        },
      },
    });
  };

  const handleCostFile = async (file) => {
    setCostFile(file);
    if (!file) {
      setCostRows([]);
      setCostHeaders([]);
      setCostMapping({ skuCol: null, catalogCol: null, costCol: null });
      setCostLog('');
      dispatch({
        type: 'SET_PRODUCT_COSTS',
        payload: {
          costMap: { exactSku: {}, normalizedSku: {}, catalogId: {}, skuEntries: [] },
          info: null,
        },
      });
      return;
    }
    setCostLoading(true);
    try {
      const { headers, rows } = await parseCostFile(file);
      const detected = buildCostMap(rows, headers);
      const initialMapping = {
        skuCol: detected.skuCol || null,
        catalogCol: detected.catalogCol || null,
        costCol: detected.costCol || null,
      };
      setCostRows(rows);
      setCostHeaders(headers);
      setCostMapping(initialMapping);
      applyCostMapping(rows, headers, initialMapping, file.name);
    } catch (err) {
      setCostLog(`❌ ${err?.message || 'Unable to read or parse the cost file.'}`);
      setCostRows([]);
      setCostHeaders([]);
    } finally {
      setCostLoading(false);
    }
  };

  const handleCostMappingChange = (nextMapping) => {
    setCostMapping(nextMapping);
    if (costFile && costRows.length >= 0) {
      applyCostMapping(costRows, costHeaders, nextMapping, costFile.name);
    }
  };

  const { packagingConfig } = state;
  const setPackaging = (patch) =>
    dispatch({ type: 'SET_PACKAGING_CONFIG', payload: { ...packagingConfig, ...patch } });

  const paidDispatchedCount = state.analysis.packagingOrderCount;
  const packagingTotal = state.analysis.packaging;

  const costCoverage = (() => {
    const matched = new Set();
    const missing = new Map();
    for (const order of state.joinedOrders) {
      if (order._finalStatus !== 'DELIVERED') continue;
      const sku = String(order.SKU ?? '').trim();
      const catalogId = String(order['Catalog ID'] ?? '').trim();
      const key = normalizeSku(sku) || `catalog:${catalogId.toLowerCase()}` || 'unknown';
      if (getCost(sku, catalogId, state.productCosts) !== null) matched.add(key);
      else missing.set(key, sku || catalogId || 'Unknown');
    }
    return { matchedCount: matched.size, missingSkus: Array.from(missing.values()).sort() };
  })();
  const loadedCostRows = state.costFileInfo?.rowCount ?? 0;

  return (
    <div className="page">
      <div className="page-header">
        <h1 className="page-title">Expense Management</h1>
        <p className="page-subtitle">Upload product costs and set packaging expenses</p>
      </div>

      <div className="section-grid">
        {/* Product costs */}
        <div className="card">
          <div className="card-title">📦 Product Cost File</div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16 }}>
            CSV or XLSX with <strong>SKU / Supplier SKU / Product SKU</strong> or <strong>Catalog ID</strong> and a cost column.
            Product Purchase Price, Purchase Cost, Purchase Price, Product Cost, Cost Price, Unit Cost, Buying Price, or Price are supported; Quantity is optional.
          </p>
          <FileDropzone
            id="cost-file-input"
            label="Drop cost CSV/XLSX here"
            hint="Accepts .csv, .xlsx"
            accept=".csv,.xlsx"
            file={costFile}
            onFile={handleCostFile}
            disabled={costLoading}
          />
          {costHeaders.length > 0 && (
            <ColumnMapper
              headers={costHeaders}
              mapping={costMapping}
              onChange={handleCostMappingChange}
            />
          )}
          {costLog && (
            <div
              style={{
                marginTop: 12,
                fontSize: 13,
                color: costLog.startsWith('❌') ? 'var(--red)' : costLog.startsWith('⚠️') ? 'var(--yellow)' : 'var(--green)',
                fontFamily: 'monospace',
              }}
            >
              {costLog}
            </div>
          )}
          {state.costFileInfo && (
            <div className="alert alert-success" style={{ marginTop: 12, marginBottom: 0 }}>
              ✅ {loadedCostRows} prices loaded · {costCoverage.matchedCount} delivered SKUs matched · {costCoverage.missingSkus.length} still missing
            </div>
          )}
          {state.costFileInfo && costCoverage.missingSkus.length > 0 && (
            <div className="alert alert-warning" style={{ marginTop: 12, marginBottom: 0 }}>
              Missing cost: {costCoverage.missingSkus.join(', ')}
            </div>
          )}
        </div>

        {/* Packaging */}
        <div className="card">
          <div className="card-title">🎁 Packaging Expenses</div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16 }}>
            Set packaging cost per paid dispatched parcel (excluding cancellations), or as a flat monthly total.
          </p>

          <div className="form-group">
            <label className="form-label">Cost Mode</label>
            <div className="toggle-group">
              <button
                id="packaging-per-parcel-btn"
                className={`toggle-btn ${packagingConfig.mode === 'per-parcel' ? 'active' : ''}`}
                onClick={() => setPackaging({ mode: 'per-parcel' })}
              >
                Per Parcel
              </button>
              <button
                id="packaging-monthly-btn"
                className={`toggle-btn ${packagingConfig.mode === 'monthly' ? 'active' : ''}`}
                onClick={() => setPackaging({ mode: 'monthly' })}
              >
                Monthly Total
              </button>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="packaging-value">
              {packagingConfig.mode === 'per-parcel' ? 'Cost per parcel (₹)' : 'Monthly total (₹)'}
            </label>
            <input
              id="packaging-value"
              type="number"
              className="form-input"
              placeholder="e.g. 15"
              value={packagingConfig.value}
              onChange={e => setPackaging({ value: e.target.value })}
              min="0"
            />
          </div>

          {packagingConfig.value && (
            <div className="card" style={{ background: 'var(--bg-elevated)', marginTop: 8, padding: '14px 16px' }}>
              <div className="pl-row">
                <span className="pl-label">Paid dispatched orders</span>
                <span className="pl-value">{paidDispatchedCount.toLocaleString('en-IN')}</span>
              </div>
              {packagingConfig.mode === 'per-parcel' && (
                <div className="pl-row">
                  <span className="pl-label">Rate per parcel</span>
                  <span className="pl-value">{formatINR(packagingConfig.value)}</span>
                </div>
              )}
              <div className="pl-row">
                <span className="pl-label" style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Total packaging cost</span>
                <span className="pl-value" style={{ color: 'var(--accent)' }}>{formatINR(packagingTotal)}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Ads & Recovery summary (from payment workbook) */}
      {(state.adsCost.length > 0 || state.recovery.length > 0) && (
        <div className="card">
          <div className="card-title">📊 Other Expenses (from Payment Workbook)</div>
          <div className="section-grid">
            {state.adsCost.length > 0 && (
              <div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>
                  Ads Cost ({state.adsCost.length} row{state.adsCost.length !== 1 ? 's' : ''})
                </div>
                <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--red)' }}>
                  {formatINR(state.adsCost.reduce((s, r) => s + Math.abs(parseAmount(r.amount) ?? 0), 0))}
                </div>
              </div>
            )}
            {state.recovery.length > 0 && (
              <div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>
                  Recovery ({state.recovery.length} row{state.recovery.length !== 1 ? 's' : ''})
                </div>
                <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--green)' }}>
                  {formatINR(state.recovery.reduce((s, r) => s + (parseAmount(r.amount) ?? 0), 0))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
