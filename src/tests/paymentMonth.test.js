import { describe, expect, it } from 'vitest';
import { summarizePaymentsByMonth } from '../logic/payments/paymentMonth.js';

const makePayment = (id, date, settlement, fields = {}) => ({
  'Sub Order No': id,
  'Payment Date': date,
  'Final Settlement Amount': settlement,
  ...fields,
});

describe('summarizePaymentsByMonth', () => {
  it('groups matched transactions by Payment Date and counts cross-month orders in each month', () => {
    const orders = [
      { 'Sub Order No': '1001', _hasPayment: true, _payment: makePayment('1001', '2026-10-12', 125) },
      { 'Sub Order No': '1002', _hasPayment: true, _payment: makePayment('1002', '2026-10-20', 75) },
      { 'Sub Order No': '1003', _hasPayment: false },
    ];
    const summary = summarizePaymentsByMonth({
      joinedOrders: orders,
      paymentTransactions: [
        { ...makePayment('1001', '2026-09-30', 100, {
          'Total Sale Amount (Incl. Shipping & GST)': 120,
          'Shipping Charge (Incl. GST)': -5,
          TCS: -1,
          Recovery: -2,
        }), _sourceMonth: 2 },
        makePayment('1001', '2026-10-02', 25, {
          'Total Sale Return Amount (Incl. Shipping & GST)': -10,
          'Return Shipping Charge (Incl. GST)': -3,
          TDS: -1,
          Compensation: 1,
        }),
        makePayment('1002', '2026-10-20', 75, {
          'Total Sale Amount (Incl. Shipping & GST)': 100,
        }),
        makePayment('9999', '2026-09-01', 900),
      ],
      adsCost: [{ date: '2026-10-31', amount: -10 }],
      recovery: [{ date: '2026-09-15', amount: 3 }],
    });

    expect(summary.rows.map((row) => row.month)).toEqual(['Sep 2026', 'Oct 2026']);
    expect(summary.rows.map((row) => row.ordersPaid)).toEqual([1, 2]);
    expect(summary.totalOrdersPaid).toBe(2);
    expect(summary.rows.map((row) => row.settlement)).toEqual([100, 100]);
    expect(summary.settlementTotal).toBe(200);
    expect(summary.rows.map((row) => row.sales)).toEqual([120, 100]);
    expect(summary.rows[1].salesReturned).toBe(-10);
    expect(summary.rows[0].shippingAndReturnShipping).toBe(-5);
    expect(summary.rows[1].shippingAndReturnShipping).toBe(-3);
    expect(summary.rows[0].tcsTds).toBe(-1);
    expect(summary.rows[1].tcsTds).toBe(-1);
    expect(summary.rows[0].recoveries).toBe(-2);
    expect(summary.rows[1].recoveries).toBe(1);
    expect(summary.rows[0].percentOfTotal).toBe(50);
    expect(summary.rows[0].recoverySheetTotal).toBe(3);
    expect(summary.rows[1].adsCost).toBe(10);
    expect(summary.totalCashReceivedAfterAdsAndRecovery).toBe(193);
  });

  it('uses a matched order payment as a fallback when transaction detail is absent', () => {
    const summary = summarizePaymentsByMonth({
      joinedOrders: [{
        'Sub Order No': '1001',
        _hasPayment: true,
        _payment: makePayment('1001', '30/09/2026', 70.5),
      }],
    });

    expect(summary.rows[0].month).toBe('Sep 2026');
    expect(summary.rows[0].settlement).toBe(70.5);
    expect(summary.totalOrdersPaid).toBe(1);
  });
});
