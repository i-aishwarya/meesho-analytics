import { parseAmount } from '../numbers.js';

const HEADER_ALIASES = {
  suborderno: 'Sub Order No',
  subordernumber: 'Sub Order No',
  suborderid: 'Sub Order No',
  livestatus: 'Live Order Status',
  liveorderstatus: 'Live Order Status',
  pricetype: 'Price Type',
  transactionid: 'Transaction ID',
  paymentdate: 'Payment Date',
  settlement: 'Settlement',
  settlementdate: 'Settlement Date',
  finalsettlementamount: 'Final Settlement Amount',
  totalsaleamountinclshippinggst: 'Total Sale Amount (Incl. Shipping & GST)',
  totalsalereturnamountinclshippinggst: 'Total Sale Return Amount (Incl. Shipping & GST)',
  shippingchargeinclgst: 'Shipping Charge (Incl. GST)',
  returnshippingchargeinclgst: 'Return Shipping Charge (Incl. GST)',
  tcs: 'TCS',
  tds: 'TDS',
  recovery: 'Recovery',
  recoveryreason: 'Recovery Reason',
  compensation: 'Compensation',
  claims: 'Claims',
  commission: 'Commission',
  platformfees: 'Platform Fees',
  platformfee: 'Platform Fees',
  returnpremium: 'Return Premium',
  othercharges: 'Other Charges',
  fixedfee: 'Fixed Fee',
  warehousingfee: 'Warehousing Fee',
};

const STRING_FIELDS = new Set([
  'Sub Order No',
  'Order Date',
  'SKU',
  'Catalog ID',
  'Price Type',
  'Live Order Status',
  'Payment Date',
  'Settlement',
  'Settlement Date',
  'Transaction ID',
  'Recovery Reason',
]);

function normalizeHeader(value) {
  return String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Canonicalize payment headers and retain duplicate columns with suffixes.
 */
export function buildHeaders(headerRow) {
  const counts = {};
  return (headerRow || []).map((cell) => {
    const raw = String(cell ?? '').trim();
    if (!raw) return '';
    const normalized = normalizeHeader(raw);
    const name = HEADER_ALIASES[normalized] || raw;
    counts[name] = (counts[name] || 0) + 1;
    return counts[name] === 1 ? name : `${name}_${counts[name]}`;
  });
}

function parseOrderPaymentRows(aoa) {
  if (!aoa || aoa.length === 0) {
    return {
      rows: [],
      headers: [],
      rowsRead: 0,
      skippedRows: [],
      missingColumns: ['Sub Order No', 'Final Settlement Amount'],
    };
  }

  const subOrderAliases = new Set(['suborderno', 'subordernumber', 'suborderid']);
  let headerRowIndex = -1;
  for (let i = 0; i < Math.min(aoa.length, 20); i++) {
    const idx = (aoa[i] || []).findIndex((cell) => subOrderAliases.has(normalizeHeader(cell)));
    if (idx !== -1) {
      headerRowIndex = i;
      break;
    }
  }
  if (headerRowIndex === -1) {
    return {
      rows: [],
      headers: [],
      rowsRead: 0,
      skippedRows: [],
      missingColumns: ['Sub Order No', 'Final Settlement Amount'],
    };
  }

  const headers = buildHeaders(aoa[headerRowIndex]);
  const missingColumns = ['Sub Order No', 'Final Settlement Amount']
    .filter((name) => !headers.includes(name));
  const dataRows = aoa.slice(headerRowIndex + 1)
    .filter((values) => values.some((value) => String(value ?? '').trim() !== ''));
  const rows = [];
  const skippedRows = [];

  for (const values of dataRows) {
    const row = {};
    headers.forEach((header, i) => {
      if (header) row[header] = values[i] ?? '';
    });

    const id = String(row['Sub Order No'] ?? '').trim();
    if (
      values._hasFormula
      || values.some((value) => String(value ?? '').trim().startsWith('='))
    ) {
      skippedRows.push({ id, reason: 'Formula row' });
      continue;
    }
    if (!id) {
      skippedRows.push({ id, reason: 'Missing Sub Order No' });
      continue;
    }
    if (parseAmount(row['Final Settlement Amount']) === null) {
      skippedRows.push({ id, reason: 'Final Settlement Amount is not numeric' });
      continue;
    }

    if (String(row['Recovery Reason'] ?? '').toLowerCase().includes('affiliate')) {
      row['Affiliate Fee'] = parseAmount(row.Recovery) ?? 0;
      row.Recovery = 0;
    }
    rows.push(row);
  }

  if (!headers.includes('Affiliate Fee')) headers.push('Affiliate Fee');
  return { rows, headers, rowsRead: dataRows.length, skippedRows, missingColumns };
}

function getPaymentTimestamp(value) {
  if (value instanceof Date) {
    const timestamp = value.getTime();
    return Number.isNaN(timestamp) ? null : timestamp;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return (value - 25569) * 86400000;
  }
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const timestamp = Date.parse(raw);
  return Number.isNaN(timestamp) ? null : timestamp;
}

function groupAndSumBySubOrderNo(rows, headers) {
  const groups = new Map();
  for (const row of rows) {
    const key = String(row['Sub Order No'] ?? '').trim();
    if (!key) continue;

    if (!groups.has(key)) {
      const first = {
        ...row,
        _priceTypes: [],
        _sourceMonths: [],
        _latestStatusTimestamp: null,
        _hasLatestStatus: false,
        _latestPaymentTimestamp: null,
      };
      groups.set(key, first);
    }
    const existing = groups.get(key);

    const paymentTimestamp = getPaymentTimestamp(row['Payment Date']);
    if (
      paymentTimestamp !== null
      && (existing._latestPaymentTimestamp === null || paymentTimestamp >= existing._latestPaymentTimestamp)
    ) {
      existing['Payment Date'] = row['Payment Date'];
      existing._latestPaymentTimestamp = paymentTimestamp;
    }

    const liveStatus = String(row['Live Order Status'] ?? '').trim();
    if (liveStatus) {
      const isLatestStatus = !existing._hasLatestStatus
        || (paymentTimestamp !== null && (
          existing._latestStatusTimestamp === null
          || paymentTimestamp >= existing._latestStatusTimestamp
        ))
        || (paymentTimestamp === null && existing._latestStatusTimestamp === null);
      if (isLatestStatus) {
        existing['Live Order Status'] = liveStatus;
        existing._latestStatusTimestamp = paymentTimestamp;
        existing._hasLatestStatus = true;
      }
    }

    const priceType = String(row['Price Type'] ?? '').trim();
    if (priceType && !existing._priceTypes.includes(priceType)) {
      existing._priceTypes.push(priceType);
    }
    const sourceMonth = row._sourceMonth;
    if (sourceMonth && !existing._sourceMonths.includes(sourceMonth)) {
      existing._sourceMonths.push(sourceMonth);
    }

    if (existing === row) continue;
    if (existing._processedRows === undefined) existing._processedRows = 1;
    else existing._processedRows++;

    if (existing._processedRows === 1) continue;
    for (const header of headers) {
      const baseHeader = header.replace(/_\d+$/, '');
      if (!header || STRING_FIELDS.has(baseHeader) || header.startsWith('_')) continue;
      const amount = parseAmount(row[header]);
      if (amount === null) continue;
      existing[header] = (parseAmount(existing[header]) ?? 0) + amount;
    }
  }

  return Array.from(groups.values()).map(({
    _processedRows,
    _latestStatusTimestamp,
    _hasLatestStatus,
    _latestPaymentTimestamp,
    ...row
  }) => row);
}

/**
 * Parse the Order Payments sheet. The Sub Order No row determines the header;
 * rows are accepted when they have an ID and numeric settlement amount.
 */
export function parseOrderPaymentsSheet(aoa) {
  const parsed = parseOrderPaymentRows(aoa);
  if (parsed.missingColumns.length > 0) {
    throw new Error(`Order Payments sheet is missing required column(s): ${parsed.missingColumns.join(', ')}.`);
  }
  return {
    rows: groupAndSumBySubOrderNo(parsed.rows, parsed.headers),
    headers: parsed.headers,
    rowsRead: parsed.rowsRead,
    skippedRows: parsed.skippedRows,
  };
}

function transactionKey(row) {
  return [
    'Sub Order No',
    'Transaction ID',
    'Price Type',
    'Payment Date',
    'Settlement',
  ].map((field) => String(row[field] ?? '').trim()).join('\u001f');
}

/**
 * Merge payment workbooks while de-duplicating identical transactions across
 * files, then aggregate all remaining transaction rows by Sub Order No.
 */
export function mergePaymentWorkbooks(paymentWorkbooks) {
  const allRows = [];
  const allHeaders = new Set();
  const previousWorkbookTransactions = new Set();
  const fileDiagnostics = [];

  for (let monthIdx = 0; monthIdx < paymentWorkbooks.length; monthIdx++) {
    const { orderPaymentsAoa } = paymentWorkbooks[monthIdx];
    if (!orderPaymentsAoa?.length) {
      throw new Error(`Payment workbook ${monthIdx + 1} has no Order Payments sheet.`);
    }
    const parsed = parseOrderPaymentRows(orderPaymentsAoa);
    const { rows, headers } = parsed;
    if (parsed.missingColumns.length > 0) {
      throw new Error(`Payment workbook ${monthIdx + 1} Order Payments sheet is missing required column(s): ${parsed.missingColumns.join(', ')}.`);
    }
    headers.forEach((header) => allHeaders.add(header));
    fileDiagnostics.push({
      rowsRead: parsed.rowsRead,
      skippedRows: parsed.skippedRows,
    });

    const workbookTransactions = new Set();
    for (const row of rows) {
      const key = transactionKey(row);
      if (monthIdx > 0 && previousWorkbookTransactions.has(key)) {
        fileDiagnostics[monthIdx].skippedRows.push({
          id: String(row['Sub Order No'] ?? '').trim(),
          reason: 'Duplicate transaction in an earlier payment file',
        });
        continue;
      }
      allRows.push({ ...row, _sourceMonth: monthIdx + 1 });
      workbookTransactions.add(key);
    }
    workbookTransactions.forEach((key) => previousWorkbookTransactions.add(key));
  }

  return {
    rows: groupAndSumBySubOrderNo(allRows, Array.from(allHeaders)),
    transactions: allRows,
    fileDiagnostics,
  };
}
