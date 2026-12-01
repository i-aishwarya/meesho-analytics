import * as XLSX from 'xlsx';
import { parseAmount } from '../numbers.js';

function normalizeHeader(value) {
  return String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

function parseSheetRows(sheet) {
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: true });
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

function findHeaderIndex(rows, matcher) {
  return rows.findIndex((row) => row.some((cell) => matcher(normalizeHeader(cell))));
}

function findColumn(headers, matcher) {
  return headers.findIndex((header) => matcher(normalizeHeader(header)));
}

function parseReportDate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  const text = String(value ?? '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : '';
}

/**
 * Parse the Ads Cost sheet using its real header row and skip non-date rows.
 * The report stores deductions as negative amounts; this returns positive spend.
 */
export function parseAdsCost(sheet) {
  if (!sheet) return [];
  const aoa = parseSheetRows(sheet);
  const headerRowIndex = findHeaderIndex(aoa, (header) => header === 'totaladscost');
  if (headerRowIndex === -1) {
    throw new Error('Could not find the "Total Ads Cost" header in the Ads Cost sheet.');
  }

  const headers = aoa[headerRowIndex].map((cell) => String(cell ?? '').trim());
  const dateIndex = findColumn(headers, (header) => header === 'deductiondate');
  const amountIndex = findColumn(headers, (header) => header === 'totaladscost');
  const campaignIndex = findColumn(headers, (header) => header === 'campaignid');
  if (dateIndex < 0 || amountIndex < 0) {
    throw new Error('The Ads Cost sheet is missing Deduction Date or Total Ads Cost.');
  }

  return aoa.slice(headerRowIndex + 1)
    .filter((row) => !row._hasFormula && parseReportDate(row[dateIndex]))
    .map((row) => {
      const amount = parseAmount(row[amountIndex]);
      return {
        date: parseReportDate(row[dateIndex]),
        description: campaignIndex >= 0 ? String(row[campaignIndex] ?? 'Ads') : 'Ads',
        amount: amount === null ? 0 : Math.abs(amount),
        _type: 'ADS',
      };
    })
    .filter((row) => row.amount !== 0);
}

/**
 * Parse the Compensation and Recovery sheet. Amounts retain their sign.
 */
export function parseRecovery(sheet) {
  if (!sheet) return [];
  const aoa = parseSheetRows(sheet);
  const headerRowIndex = findHeaderIndex(aoa, (header) =>
    header === 'amount' || header.startsWith('amountincgst')
  );
  if (headerRowIndex === -1) {
    throw new Error('Could not find the Amount column in the Compensation and Recovery sheet.');
  }

  const headers = aoa[headerRowIndex].map((cell) => String(cell ?? '').trim());
  const dateIndex = findColumn(headers, (header) => header === 'date');
  const programIndex = findColumn(headers, (header) => header === 'programname');
  const reasonIndex = findColumn(headers, (header) => header === 'reason');
  const amountIndex = findColumn(headers, (header) =>
    header === 'amount' || header.startsWith('amountincgst')
  );

  return aoa.slice(headerRowIndex + 1)
    .filter((row) => !row._hasFormula)
    .map((row) => {
      const amount = parseAmount(row[amountIndex]);
      const reason = reasonIndex >= 0 ? String(row[reasonIndex] ?? '').trim() : '';
      const program = programIndex >= 0 ? String(row[programIndex] ?? '').trim() : '';
      return {
        date: dateIndex >= 0 ? row[dateIndex] : '',
        description: reason || program || 'Recovery',
        amount,
        _type: 'RECOVERY',
      };
    })
    .filter((row) => row.amount !== null && row.amount !== 0);
}
