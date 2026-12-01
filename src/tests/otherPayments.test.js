import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { parseAdsCost, parseRecovery } from '../logic/payments/otherPayments.js';

const makeSheet = (rows) => XLSX.utils.aoa_to_sheet(rows);

describe('other payment parsing', () => {
  it('detects the Ads Cost header row and skips the formula row', () => {
    const sheet = makeSheet([
      ['Meesho Ads deductions'],
      ['Deduction Date', 'Campaign ID', 'Total Ads Cost'],
      ['2026-09-01', 'formula row', -999],
      ['2026-09-01', 'CMP001', -1250.5],
      ['2026-09-02', 'CMP002', -1152.07],
    ]);
    sheet.A3.f = 'TODAY()';

    expect(parseAdsCost(sheet)).toEqual([
      { date: '2026-09-01', description: 'CMP001', amount: 1250.5, _type: 'ADS' },
      { date: '2026-09-02', description: 'CMP002', amount: 1152.07, _type: 'ADS' },
    ]);
  });

  it('detects the Compensation and Recovery amount header and preserves signed values', () => {
    const sheet = makeSheet([
      ['Date', 'Program Name', 'Reason', 'Amount (inc GST) INR'],
      ['2026-09-01', 'Program', 'Recovery credit', -942.82],
      ['2026-09-02', 'Program', 'Compensation', 100],
    ]);

    expect(parseRecovery(sheet)).toEqual([
      { date: '2026-09-01', description: 'Recovery credit', amount: -942.82, _type: 'RECOVERY' },
      { date: '2026-09-02', description: 'Compensation', amount: 100, _type: 'RECOVERY' },
    ]);
  });

  it('uses the detected amount header even when its value is comma-formatted', () => {
    const sheet = makeSheet([
      ['Report'],
      ['Deduction Date', 'Campaign ID', 'Total Ads Cost'],
      ['2026-09-03', 'CMP003', '-₹1,250.50'],
    ]);

    expect(parseAdsCost(sheet)[0].amount).toBe(1250.5);
  });

  it('loads the verified 25-row ads total', () => {
    const dataRows = Array.from({ length: 24 }, (_, i) => [
      `2026-09-${String(i + 1).padStart(2, '0')}`,
      `CMP${i + 1}`,
      -100,
    ]);
    dataRows.push(['2026-09-25', 'CMP25', -2.57]);
    const sheet = makeSheet([
      ['Deduction Date', 'Campaign ID', 'Total Ads Cost'],
      ...dataRows,
    ]);
    const rows = parseAdsCost(sheet);
    expect(rows).toHaveLength(25);
    expect(rows.reduce((sum, row) => sum + row.amount, 0)).toBeCloseTo(2402.57, 2);
  });
});
