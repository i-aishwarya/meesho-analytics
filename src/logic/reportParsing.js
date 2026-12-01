import * as XLSX from 'xlsx';

/**
 * Read a File object as an ArrayBuffer.
 */
function readFileAsArrayBuffer(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target.result);
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
}

/**
 * Read a File object as text.
 */
function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target.result);
    reader.onerror = reject;
    reader.readAsText(file);
  });
}

/**
 * Parse CSV text without allowing spreadsheet-style coercion of IDs or dates.
 */
function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let value = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (char === ',' && !quoted) {
      row.push(value.trim());
      value = '';
    } else if ((char === '\r' || char === '\n') && !quoted) {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(value.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      value = '';
    } else {
      value += char;
    }
  }

  row.push(value.trim());
  if (row.some((cell) => cell !== '')) rows.push(row);
  return rows;
}

function objectsFromCsvRows(csvRows, headerRowIndex = 0) {
  const headers = (csvRows[headerRowIndex] || []).map((header) =>
    String(header ?? '').replace(/^\uFEFF/, '').trim()
  );
  return csvRows.slice(headerRowIndex + 1).map((values) => {
    const row = {};
    headers.forEach((header, i) => {
      if (header) row[header] = values[i] ?? '';
    });
    return row;
  });
}

export function parseCsvText(text) {
  const csvRows = parseCsvRows(text);
  return csvRows.length < 2 ? [] : objectsFromCsvRows(csvRows);
}

function normalizeHeader(value) {
  return String(value ?? '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const COST_HEADER_ALIASES = {
  sku: ['sku', 'suppliersku', 'productsku', 'skucode'],
  catalog: ['catalogid'],
  cost: [
    'productpurchaseprice',
    'productpurchasecost',
    'purchasecost',
    'purchaseprice',
    'productcost',
    'costprice',
    'unitcost',
    'cost',
    'buyingprice',
    'price',
  ],
  quantity: ['quantity', 'qty'],
};

function findCostHeaderRowIndex(aoa) {
  return aoa.findIndex((row) => {
    const values = row.map(normalizeHeader);
    const hasProductKey = COST_HEADER_ALIASES.sku.some((name) => values.includes(name))
      || COST_HEADER_ALIASES.catalog.some((name) => values.includes(name));
    const hasCost = COST_HEADER_ALIASES.cost.some((name) => values.includes(name));
    return hasProductKey && hasCost;
  });
}

function objectsFromAoa(aoa, headerRowIndex) {
  const headers = (aoa[headerRowIndex] || []).map((value) => String(value ?? '').trim());
  const rows = aoa.slice(headerRowIndex + 1)
    .filter((values) => values.some((value) => String(value ?? '').trim() !== ''))
    .map((values) => {
      const row = {};
      headers.forEach((header, i) => {
        if (header) row[header] = values[i] ?? '';
      });
      return row;
    });
  return { headers, rows };
}

function parseCostAoa(aoa) {
  const headerRowIndex = findCostHeaderRowIndex(aoa);
  if (headerRowIndex === -1) {
    throw new Error('Could not find a cost-file header row with a SKU or Catalog ID and a cost column.');
  }
  return objectsFromAoa(aoa, headerRowIndex);
}

/**
 * Convert a SheetJS worksheet to an array of row arrays (AOA).
 * Returns the full 2D array including all rows.
 */
function sheetToAoa(sheet) {
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  if (!sheet?.['!ref']) return rows;
  const range = XLSX.utils.decode_range(sheet['!ref']);
  rows.forEach((row, rowIndex) => {
    const sheetRow = range.s.r + rowIndex;
    for (let columnIndex = 0; columnIndex < row.length; columnIndex++) {
      const cell = sheet[XLSX.utils.encode_cell({
        r: sheetRow,
        c: range.s.c + columnIndex,
      })];
      if (cell?.f) {
        row._hasFormula = true;
        break;
      }
    }
  });
  return rows;
}

/**
 * Find the index of the header row in an AOA.
 * The header row is the first row that has >= minCells non-empty cells.
 */
export function findHeaderRowIndex(aoa, minCells = 5) {
  for (let i = 0; i < aoa.length; i++) {
    const nonEmpty = aoa[i].filter((c) => String(c).trim() !== '').length;
    if (nonEmpty >= minCells) return i;
  }
  return 0;
}

/**
 * Convert AOA to array of objects, given the header row index.
 * skipRows: additional rows to skip after the header row (e.g. formula description row).
 */
export function aoaToObjects(aoa, headerRowIndex, skipRows = 0) {
  const headers = aoa[headerRowIndex].map((h) => String(h).trim());
  const dataStart = headerRowIndex + 1 + skipRows;
  return aoa.slice(dataStart)
    .filter((row) => row.some((c) => String(c).trim() !== ''))
    .map((row) => {
      const obj = {};
      headers.forEach((h, i) => { obj[h] = row[i] ?? ''; });
      return obj;
    });
}

/**
 * Parse the Order CSV file.
 * Returns { headers, rows } where rows are plain objects.
 */
export async function parseOrderCsv(file) {
  const text = await readFileAsText(file);
  const csvRows = parseCsvRows(text);
  if (csvRows.length === 0) return { headers: [], rows: [] };
  const headers = csvRows[0].map((header) => {
    const raw = String(header ?? '').replace(/^\uFEFF/, '').trim();
    const normalized = normalizeHeader(raw);
    if (normalized === 'reasonforcreditentry') return 'Reason for Credit Entry';
    if (normalized === 'suborderno' || normalized === 'subordernumber') return 'Sub Order No';
    if (normalized === 'catalogid') return 'Catalog ID';
    if (normalized === 'orderdate') return 'Order Date';
    if (normalized === 'sku') return 'SKU';
    if (normalized === 'quantity' || normalized === 'qty') return 'Quantity';
    if (normalized.startsWith('supplierdiscountedprice')) return 'Supplier Discounted Price';
    if (normalized.startsWith('supplierlistedprice')) return 'Supplier Listed Price';
    return raw;
  });
  const rows = csvRows.slice(1).map((values) => {
    const row = {};
    headers.forEach((header, i) => {
      if (header) row[header] = values[i] ?? '';
    });
    return row;
  });
  return { headers, rows };
}

/**
 * Parse a cost file (CSV or XLSX).
 * Returns { headers, rows }.
 */
export async function parseCostFile(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith('.csv')) {
    const text = await readFileAsText(file);
    return parseCostAoa(parseCsvRows(text));
  }
  // XLSX
  const buffer = await readFileAsArrayBuffer(file);
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const aoa = sheetToAoa(sheet);
  return parseCostAoa(aoa);
}

/**
 * Parse the full payment workbook.
 * Returns { orderPaymentsAoa, adsCostSheet, recoverySheet, sheetNames }
 * so each consumer can further process its sheet.
 */
export async function parsePaymentWorkbook(file) {
  const buffer = await readFileAsArrayBuffer(file);
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetNames = wb.SheetNames;

  const getSheet = (candidates) => {
    for (const candidate of candidates) {
      const match = sheetNames.find(
        (n) => n.toLowerCase().includes(candidate.toLowerCase())
      );
      if (match) return wb.Sheets[match];
    }
    return null;
  };

  let orderPaymentsSheet = getSheet(['Order Payment', 'order payment']);
  if (!orderPaymentsSheet) {
    // Fallback: detect by presence of "Sub Order No" header in first rows
    for (const name of sheetNames) {
      const aoa = sheetToAoa(wb.Sheets[name]);
      const hasSubOrder = aoa.slice(0, 20).some((row) =>
        (row || []).some((cell) => {
          const v = String(cell ?? '').trim().toLowerCase();
          return v === 'sub order no' || v === 'sub order number' || v === 'suborder no';
        })
      );
      if (hasSubOrder) {
        orderPaymentsSheet = wb.Sheets[name];
        break;
      }
    }
  }

  const adsCostSheet = getSheet(['Ads Cost', 'ads cost', 'Ad Cost']);
  const recoverySheet = getSheet(['Compensation', 'Recovery', 'compensation']);

  return {
    orderPaymentsAoa: orderPaymentsSheet ? sheetToAoa(orderPaymentsSheet) : [],
    adsCostSheet,
    recoverySheet,
    sheetNames,
  };
}
