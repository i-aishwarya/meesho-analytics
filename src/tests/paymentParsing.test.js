import { describe, it, expect } from 'vitest';
import { buildHeaders, parseOrderPaymentsSheet, mergePaymentWorkbooks } from '../logic/payments/paymentParsing.js';
import { reconcileOrders } from '../logic/payments/paymentReconciliation.js';
import { ORDER_STATUSES } from '../logic/orders/orderClassification.js';

describe('buildHeaders', () => {
  it('passes unique headers through unchanged', () => {
    const row = ['Sub Order No', 'Amount', 'Status'];
    expect(buildHeaders(row)).toEqual(['Sub Order No', 'Amount', 'Status']);
  });

  it('disambiguates duplicate column names with _2, _3 suffixes', () => {
    const row = ['Fixed Fee', 'Amount', 'Fixed Fee', 'Warehousing fee', 'Warehousing fee'];
    const headers = buildHeaders(row);
    expect(headers[0]).toBe('Fixed Fee');
    expect(headers[2]).toBe('Fixed Fee_2');
    expect(headers[3]).toBe('Warehousing Fee');
    expect(headers[4]).toBe('Warehousing Fee_2');
  });

  it('handles empty cells in header row', () => {
    const row = ['Sub Order No', '', 'Amount'];
    const headers = buildHeaders(row);
    expect(headers[1]).toBe('');
  });
});

describe('parseOrderPaymentsSheet', () => {
  // Build a mock AOA matching the real sheet layout:
  // Row 0: group header
  // Row 1: real column headers (may have duplicates)
  // Row 2: formula/description row ← SKIP
  // Row 3+: data

  const makeAoa = (dataRows) => [
    ['Order Details', '', '', 'Fee Details', '', ''],          // Row 0: group header
    ['Sub Order No', 'Price Type', 'Final Settlement Amount', 'Fixed Fee', 'Fixed Fee', 'Live Order Status', 'Recovery Reason'], // Row 1: headers (Fixed Fee duplicated)
    ['=SUM(C4:C100)', 'Formula row', 'skip me', '', '', ''],   // Row 2: formula row
    ...dataRows,                                                // Row 3+: data
  ];

  it('skips group header row and formula row, reads data from row 3', () => {
    const aoa = makeAoa([
      ['1001', 'BASIC', 500, 20, 5, 'Delivered'],
    ]);
    const { rows, rowsRead, skippedRows } = parseOrderPaymentsSheet(aoa);
    expect(rows).toHaveLength(1);
    expect(rows[0]['Sub Order No']).toBe('1001');
    expect(rows[0]['Final Settlement Amount']).toBe(500);
    expect(rowsRead).toBe(2);
    expect(skippedRows).toEqual([{ id: '=SUM(C4:C100)', reason: 'Formula row' }]);
  });

  it('disambiguates duplicate Fixed Fee columns', () => {
    const aoa = makeAoa([
      ['1002', 'BASIC', 300, 15, 8, 'Delivered'],
    ]);
    const { rows, headers } = parseOrderPaymentsSheet(aoa);
    expect(headers).toContain('Fixed Fee');
    expect(headers).toContain('Fixed Fee_2');
    expect(rows[0]['Fixed Fee']).toBe(15);
    expect(rows[0]['Fixed Fee_2']).toBe(8);
  });

  it('accepts any non-empty order ID with a numeric settlement amount', () => {
    const aoa = [
      ['group'],
      ['Sub Order No', 'Final Settlement Amount', 'Transaction ID'],
      ['=SUM(B4:B100)', '', ''],
      ['12345_1', 42.5, 'TX1'],
      ['not-an-order', 999, 'TX2'],
    ];
    const { rows } = parseOrderPaymentsSheet(aoa);
    expect(rows).toHaveLength(2);
    expect(rows[0]['Sub Order No']).toBe('12345_1');
    expect(rows[0]['Final Settlement Amount']).toBe(42.5);
    expect(rows[1]['Sub Order No']).toBe('not-an-order');
  });

  it('skips formula-marked rows even when their cached order ID looks valid', () => {
    const aoa = makeAoa([
      ['1010', 'BASIC', 500, 20, 0, 'Delivered'],
    ]);
    aoa[3]._hasFormula = true;
    expect(parseOrderPaymentsSheet(aoa).rows).toHaveLength(0);
  });

  it('sums BASIC and PREMIUM_RETURN rows for the same Sub Order No', () => {
    const aoa = makeAoa([
      ['1003', 'BASIC',           300, 15, 0, 'Delivered'],
      ['1003', 'PREMIUM_RETURN',  -50, 10, 0, 'Delivered'],
    ]);
    const { rows } = parseOrderPaymentsSheet(aoa);
    expect(rows).toHaveLength(1);
    expect(rows[0]['Sub Order No']).toBe('1003');
    // Settlement should be summed: 300 + (-50) = 250
    expect(rows[0]['Final Settlement Amount']).toBe(250);
    expect(rows[0]._priceTypes).toContain('BASIC');
    expect(rows[0]._priceTypes).toContain('PREMIUM_RETURN');
  });

  it('sums currency-formatted numeric strings without truncating comma groups', () => {
    const aoa = makeAoa([
      ['1004', 'BASIC', '₹1,250.50', 'Rs. 20', 0, 'Delivered'],
      ['1004', 'PREMIUM_RETURN', '(₹250.50)', '₹5', 0, 'Delivered'],
    ]);
    const { rows } = parseOrderPaymentsSheet(aoa);
    expect(rows[0]['Final Settlement Amount']).toBe(1000);
    expect(rows[0]['Fixed Fee']).toBe(25);
  });

  it('handles 169 multi-row orders correctly (3469 rows → 3300 unique)', () => {
    const dataRows = [];
    // 3131 single-row orders
    for (let i = 1; i <= 3131; i++) {
      dataRows.push([String(i), 'BASIC', 100, 5, 0, 'Delivered']);
    }
    // 169 orders with 2 rows each
    for (let i = 3132; i <= 3300; i++) {
      dataRows.push([String(i), 'BASIC', 200, 10, 0, 'Delivered']);
      dataRows.push([String(i), 'PREMIUM_RETURN', -30, 5, 0, 'Delivered']);
    }
    const aoa = makeAoa(dataRows);
    const { rows } = parseOrderPaymentsSheet(aoa);
    expect(rows).toHaveLength(3300);
  });

  it('reports missing required columns', () => {
    expect(() => parseOrderPaymentsSheet([['header1'], ['header2']]))
      .toThrow('Sub Order No, Final Settlement Amount');
  });

  it('splits affiliate Recovery into a distinct fee field', () => {
    const { rows } = parseOrderPaymentsSheet([
      ['Sub Order No', 'Final Settlement Amount', 'Recovery', 'Recovery Reason'],
      ['A-123', 100, -12.5, 'Affiliate Fee adjustment'],
    ]);

    expect(rows[0].Recovery).toBe(0);
    expect(rows[0]['Affiliate Fee']).toBe(-12.5);
  });
});

describe('mergePaymentWorkbooks', () => {
  const makeWorkbook = (orders) => ({
    orderPaymentsAoa: [
      ['Order Details', '', '', '', '', ''],
      ['Sub Order No', 'Transaction ID', 'Price Type', 'Payment Date', 'Settlement', 'Final Settlement Amount'],
      ['=SUM(F4:F100)', '', '', '', '', ''],
      ...orders.map((o) => [o.id, o.transactionId || 'TX1', o.priceType || 'BASIC', o.date || '2026-09-01', o.settlement || 'SET1', o.amount]),
    ],
  });

  it('tags rows from first file with sourceMonth 1', () => {
    const wb = makeWorkbook([{ id: '1001', amount: 100 }]);
    const { rows } = mergePaymentWorkbooks([wb]);
    expect(rows[0]._sourceMonth).toBe(1);
  });

  it('tags rows from second file with sourceMonth 2', () => {
    const wb1 = makeWorkbook([{ id: '1001', amount: 100 }]);
    const wb2 = makeWorkbook([{ id: '9999', amount: 200 }]);
    const { rows } = mergePaymentWorkbooks([wb1, wb2]);
    const month2 = rows.find((r) => r['Sub Order No'] === '9999');
    expect(month2._sourceMonth).toBe(2);
  });

  it('deduplicates identical transactions across files but keeps distinct transactions', () => {
    const shared = { id: '1001', transactionId: 'TX1', priceType: 'BASIC', date: '2026-09-01', settlement: 'SET1', amount: 100 };
    const wb1 = makeWorkbook([shared]);
    const wb2 = makeWorkbook([
      shared,
      { id: '1001', transactionId: 'TX2', priceType: 'PREMIUM_RETURN', date: '2026-09-02', settlement: 'SET2', amount: 25 },
    ]);
    const { rows, transactions } = mergePaymentWorkbooks([wb1, wb2]);
    expect(rows).toHaveLength(1);
    expect(rows[0]['Sub Order No']).toBe('1001');
    expect(rows[0]['Final Settlement Amount']).toBe(125);
    expect(rows[0]._priceTypes).toEqual(['BASIC', 'PREMIUM_RETURN']);
    expect(rows[0]._sourceMonths).toEqual([1, 2]);
    expect(transactions).toHaveLength(2);
  });

  it('uses the latest dated nonblank Live Order Status across payment files', () => {
    const makeStatusWorkbook = (rows) => ({
      orderPaymentsAoa: [
        ['Order Details', '', '', '', '', '', ''],
        ['Sub Order No', 'Transaction ID', 'Price Type', 'Payment Date', 'Settlement', 'Final Settlement Amount', 'Live Order Status'],
        ['=SUM(F4:F100)', '', '', '', '', '', ''],
        ...rows,
      ],
    });

    const { rows } = mergePaymentWorkbooks([
      makeStatusWorkbook([['123456', 'TX-SHIPPED', 'BASIC', '2026-09-10', 'SET-SHIPPED', 59, 'Shipped']]),
      makeStatusWorkbook([
        ['123456', 'TX-RETURN', 'PREMIUM_RETURN', '2026-10-12', 'SET-RETURN', -216, 'Return'],
        ['123456', 'TX-LATEST-BLANK', 'BASIC', '2026-10-25', 'SET-LATEST-BLANK', 0, ''],
      ]),
    ]);

    expect(rows[0]['Final Settlement Amount']).toBe(-157);
    expect(rows[0]['Live Order Status']).toBe('Return');
    expect(rows[0]['Payment Date']).toBe('2026-10-25');
    const { joinedOrders } = reconcileOrders(
      [{ 'Sub Order No': '123456', _status: ORDER_STATUSES.DELIVERED }],
      rows
    );
    expect(joinedOrders[0]._finalStatus).toBe(ORDER_STATUSES.RETURN);
  });
});
