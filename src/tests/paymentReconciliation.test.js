import { describe, it, expect } from 'vitest';
import { reconcileOrders, groupByFinalStatus } from '../logic/payments/paymentReconciliation.js';
import { ORDER_STATUSES } from '../logic/orders/orderClassification.js';

const makeOrder = (id, status) => ({
  'Sub Order No': id,
  _status: status,
  'Supplier Discounted Price': 300,
});

const makePayment = (id, liveStatus = 'Delivered', amount = 300) => ({
  'Sub Order No': id,
  'Live Order Status': liveStatus,
  'Amount': amount,
});

describe('reconcileOrders', () => {
  it('matches Sept orders that have payments', () => {
    const orders = [makeOrder('ORD001', ORDER_STATUSES.DELIVERED)];
    const payments = [makePayment('ORD001')];
    const { joinedOrders } = reconcileOrders(orders, payments);
    expect(joinedOrders[0]._hasPayment).toBe(true);
    expect(joinedOrders[0]._payment['Sub Order No']).toBe('ORD001');
  });

  it('keeps Sept orders with no payment in joinedOrders with _hasPayment=false', () => {
    const orders = [
      makeOrder('ORD001', ORDER_STATUSES.DELIVERED),
      makeOrder('ORD002', ORDER_STATUSES.CANCELLED),
    ];
    const payments = [makePayment('ORD001')];
    const { joinedOrders } = reconcileOrders(orders, payments);
    expect(joinedOrders).toHaveLength(2);
    const unmatched = joinedOrders.find((o) => o['Sub Order No'] === 'ORD002');
    expect(unmatched._hasPayment).toBe(false);
    expect(unmatched._payment).toBeNull();
  });

  it('puts non-Sept payments (no matching order) into unmatchedPayments', () => {
    const orders = [makeOrder('SEPT001', ORDER_STATUSES.DELIVERED)];
    const payments = [
      makePayment('SEPT001'),
      makePayment('OCT001'), // different month order
      makePayment('OCT002'),
    ];
    const { unmatchedPayments } = reconcileOrders(orders, payments);
    expect(unmatchedPayments).toHaveLength(2);
    expect(unmatchedPayments.map((p) => p['Sub Order No'])).toContain('OCT001');
  });

  it('applies cross-check: DELIVERED + payment Return → RETURN', () => {
    const orders = [makeOrder('ORD001', ORDER_STATUSES.DELIVERED)];
    const payments = [makePayment('ORD001', 'Return')];
    const { joinedOrders } = reconcileOrders(orders, payments);
    expect(joinedOrders[0]._finalStatus).toBe(ORDER_STATUSES.RETURN);
  });

  it('applies cross-check: DELIVERED + payment Exchange → EXCHANGE', () => {
    const orders = [makeOrder('ORD001', ORDER_STATUSES.DELIVERED)];
    const payments = [makePayment('ORD001', 'Exchange')];
    const { joinedOrders } = reconcileOrders(orders, payments);
    expect(joinedOrders[0]._finalStatus).toBe(ORDER_STATUSES.EXCHANGE);
  });

  it('flags status conflicts and keeps LOST unchanged', () => {
    const orders = [makeOrder('ORD001', ORDER_STATUSES.LOST)];
    const payments = [makePayment('ORD001', 'Return')];
    const { joinedOrders } = reconcileOrders(orders, payments);
    expect(joinedOrders[0]._finalStatus).toBe(ORDER_STATUSES.LOST);
    expect(joinedOrders[0]._statusConflict).toBe(true);
    expect(joinedOrders[0]._statusConflictDetails).toContain('LOST');
  });

  it('matches the September acceptance counts and reclassifies returns/exchanges', () => {
    const orders = [];
    for (let i = 1; i <= 2265; i++) orders.push(makeOrder(`SEPT${i}`, ORDER_STATUSES.DELIVERED));
    for (let i = 1; i <= 684; i++) orders.push(makeOrder(`RTO${i}`, ORDER_STATUSES.RTO_COMPLETE));
    for (let i = 1; i <= 419; i++) orders.push(makeOrder(`CAN${i}`, ORDER_STATUSES.CANCELLED));
    for (let i = 1; i <= 3; i++) orders.push(makeOrder(`LOST${i}`, ORDER_STATUSES.LOST));

    const payments = [];
    for (let i = 1; i <= 1278; i++) {
      const liveStatus = i <= 125 ? 'Return' : i <= 131 ? 'Exchange' : 'Delivered';
      payments.push(makePayment(`SEPT${i}`, liveStatus));
    }
    for (let i = 1; i <= 2023; i++) payments.push(makePayment(`OTHER${i}`));

    const { joinedOrders, unmatchedPayments } = reconcileOrders(orders, payments);

    expect(joinedOrders).toHaveLength(3371);
    const matched = joinedOrders.filter((o) => o._hasPayment);
    const unmatched = joinedOrders.filter((o) => !o._hasPayment);
    expect(matched).toHaveLength(1278);
    expect(unmatched).toHaveLength(2093);
    expect(unmatchedPayments).toHaveLength(2023);
    const statusCounts = groupByFinalStatus(joinedOrders);
    expect(statusCounts[ORDER_STATUSES.DELIVERED]).toHaveLength(2134);
    expect(statusCounts[ORDER_STATUSES.RTO_COMPLETE]).toHaveLength(684);
    expect(statusCounts[ORDER_STATUSES.CANCELLED]).toHaveLength(419);
    expect(statusCounts[ORDER_STATUSES.RETURN]).toHaveLength(125);
    expect(statusCounts[ORDER_STATUSES.EXCHANGE]).toHaveLength(6);
    expect(statusCounts[ORDER_STATUSES.LOST]).toHaveLength(3);
  });
});

describe('groupByFinalStatus', () => {
  it('groups orders by _finalStatus correctly', () => {
    const orders = [
      { _finalStatus: ORDER_STATUSES.DELIVERED },
      { _finalStatus: ORDER_STATUSES.DELIVERED },
      { _finalStatus: ORDER_STATUSES.RETURN },
      { _finalStatus: ORDER_STATUSES.RTO_COMPLETE },
    ];
    const groups = groupByFinalStatus(orders);
    expect(groups[ORDER_STATUSES.DELIVERED]).toHaveLength(2);
    expect(groups[ORDER_STATUSES.RETURN]).toHaveLength(1);
    expect(groups[ORDER_STATUSES.RTO_COMPLETE]).toHaveLength(1);
  });
});
