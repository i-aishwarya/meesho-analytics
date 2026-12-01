import { describe, it, expect } from 'vitest';
import { calcProfitLoss } from '../logic/financial.js';
import { ORDER_STATUSES } from '../logic/orders/orderClassification.js';

const makeOrder = (id, status, payment = null, quantity = 1) => ({
  'Sub Order No': id,
  SKU: `sku-${id}`,
  'Catalog ID': `cat-${id}`,
  Quantity: quantity,
  _status: status,
  _finalStatus: status,
  _hasPayment: payment !== null,
  _payment: payment,
});

const makePayment = (settlement, fields = {}) => ({
  'Final Settlement Amount': settlement,
  ...fields,
});

const calculate = (joinedOrders, options = {}) => calcProfitLoss({
  joinedOrders,
  costMap: {},
  packagingConfig: null,
  adsCost: [],
  recovery: [],
  ...options,
});

describe('calcProfitLoss', () => {
  it('uses matched Final Settlement Amounts across order statuses, not listed price', () => {
    const orders = [
      makeOrder('1001', ORDER_STATUSES.DELIVERED, makePayment(500)),
      makeOrder('1002', ORDER_STATUSES.RTO_COMPLETE, makePayment(-50)),
      makeOrder('1003', ORDER_STATUSES.CANCELLED, null),
    ];
    const result = calculate(orders);
    expect(result.settlement).toBe(450);
    expect(result.revenue).toBe(450);
    expect(result.pendingPaymentCount).toBe(0);
    expect(result.paymentStatusCounts.NOT_APPLICABLE).toBe(1);
  });

  it('keeps the verified September settlement amount to paise precision', () => {
    const result = calculate([
      makeOrder('1001', ORDER_STATUSES.DELIVERED, makePayment(58327.2)),
    ]);
    expect(result.settlement).toBe(58327.2);
  });

  it('sums the settlement breakdown components to the settlement total', () => {
    const payment = makePayment(58.25, {
      'Total Sale Amount (Incl. Shipping & GST)': 100,
      'Total Sale Return Amount (Incl. Shipping & GST)': -20,
      'Shipping Charge (Incl. GST)': -5,
      'Return Shipping Charge (Incl. GST)': -3,
      TCS: -1,
      TDS: -2,
      Recovery: -4,
      Compensation: 1,
      Claims: 0.25,
      Commission: -8,
      'Platform Fees': 0,
      'Return Premium': 0,
      'Other Charges': 0,
    });
    const result = calculate([makeOrder('1001', ORDER_STATUSES.DELIVERED, payment)]);
    const breakdown = result.settlementBreakdown;
    expect(
      breakdown.sales
      + breakdown.salesReturned
      + breakdown.shipping
      + breakdown.returnShipping
      + breakdown.tcsTds
      + breakdown.recoveryCompensation
      + breakdown.otherAdjustments
    ).toBeCloseTo(breakdown.total, 10);
    expect(breakdown.total).toBe(58.25);
    expect(breakdown.otherAdjustments).toBeCloseTo(-8, 10);
  });

  it('matches COGS only for paid delivered/exchange and tracks unpaid delivered COGS separately', () => {
    const orders = [
      makeOrder('1001', ORDER_STATUSES.DELIVERED, makePayment(500), 2),
      makeOrder('1002', ORDER_STATUSES.EXCHANGE, makePayment(100), 1),
      makeOrder('1003', ORDER_STATUSES.DELIVERED, null, 3),
      makeOrder('1004', ORDER_STATUSES.RTO_COMPLETE, makePayment(10), 4),
    ];
    const result = calculate(orders, { costMap: { 'sku-1001': 10, 'sku-1002': 20, 'sku-1003': 5 } });
    expect(result.cogs).toBe(40);
    expect(result.pendingCogs).toBe(15);
    expect(result.pendingDeliveredCount).toBe(1);
  });

  it('charges per-parcel packaging for paid dispatched non-cancelled orders only', () => {
    const orders = [
      makeOrder('1001', ORDER_STATUSES.DELIVERED, makePayment(500)),
      makeOrder('1002', ORDER_STATUSES.RTO_COMPLETE, makePayment(-20)),
      makeOrder('1003', ORDER_STATUSES.RETURN, makePayment(-10)),
      makeOrder('1004', ORDER_STATUSES.CANCELLED, makePayment(0)),
      makeOrder('1005', ORDER_STATUSES.DELIVERED, null),
    ];
    const result = calculate(orders, { packagingConfig: { mode: 'per-parcel', value: 15 } });
    expect(result.packagingOrderCount).toBe(3);
    expect(result.packaging).toBe(45);
  });

  it('subtracts absolute ads deductions and adds the signed recovery sheet total', () => {
    const result = calculate(
      [makeOrder('1001', ORDER_STATUSES.DELIVERED, makePayment(500))],
      { adsCost: [{ amount: -100 }, { amount: 25 }], recovery: [{ amount: -20 }] }
    );
    expect(result.adSpend).toBe(125);
    expect(result.recoveryTotal).toBe(-20);
    expect(result.netProfit).toBe(355);
  });

  it('marks paid delivered orders with missing cost incomplete but excludes pending SKUs', () => {
    const result = calculate([
      makeOrder('1001', ORDER_STATUSES.DELIVERED, makePayment(500)),
      makeOrder('1002', ORDER_STATUSES.DELIVERED, null),
    ]);
    expect(result.isProfitComplete).toBe(false);
    expect(result.missingCostSkus).toEqual(['sku-1001']);
    expect(result.cogsUnknownCount).toBe(1);
  });

  it('classifies payment rows as paid, zero, deducted, or pending', () => {
    const result = calculate([
      makeOrder('1001', ORDER_STATUSES.DELIVERED, makePayment(10)),
      makeOrder('1002', ORDER_STATUSES.DELIVERED, makePayment(0)),
      makeOrder('1003', ORDER_STATUSES.RTO_COMPLETE, makePayment(-1)),
      makeOrder('1004', ORDER_STATUSES.DELIVERED, null),
      makeOrder('1005', ORDER_STATUSES.CANCELLED, null),
    ]);
    expect(result.paymentStatusCounts).toEqual({
      PAID: 1,
      ZERO_SETTLEMENT: 1,
      DEDUCTED: 1,
      PENDING: 1,
      NOT_APPLICABLE: 1,
    });
    expect(result.pendingPaymentCount).toBe(1);
  });
});
