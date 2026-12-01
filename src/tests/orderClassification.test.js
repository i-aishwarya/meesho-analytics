import { describe, it, expect } from 'vitest';
import {
  classifyOrder,
  reclassifyFromPayment,
  classifyOrders,
  ORDER_STATUSES,
} from '../logic/orders/orderClassification.js';

const makeOrder = (status) => ({ 'Reason for Credit Entry': status });
const makePayment = (liveStatus) => ({ 'Live Order Status': liveStatus });

describe('classifyOrder', () => {
  it('classifies DELIVERED correctly', () => {
    expect(classifyOrder(makeOrder('DELIVERED'))).toBe(ORDER_STATUSES.DELIVERED);
  });

  it('classifies RTO_COMPLETE correctly', () => {
    expect(classifyOrder(makeOrder('RTO_COMPLETE'))).toBe(ORDER_STATUSES.RTO_COMPLETE);
  });

  it('classifies CANCELLED correctly', () => {
    expect(classifyOrder(makeOrder('CANCELLED'))).toBe(ORDER_STATUSES.CANCELLED);
  });

  it('classifies LOST correctly (real data status)', () => {
    expect(classifyOrder(makeOrder('LOST'))).toBe(ORDER_STATUSES.LOST);
  });

  it('is case-insensitive', () => {
    expect(classifyOrder(makeOrder('delivered'))).toBe(ORDER_STATUSES.DELIVERED);
    expect(classifyOrder(makeOrder('cancelled'))).toBe(ORDER_STATUSES.CANCELLED);
  });

  it('classifies unknown status as OTHER', () => {
    expect(classifyOrder(makeOrder('MYSTERY_STATUS'))).toBe(ORDER_STATUSES.OTHER);
    expect(classifyOrder(makeOrder(''))).toBe(ORDER_STATUSES.OTHER);
  });
});

describe('reclassifyFromPayment', () => {
  it('overrides DELIVERED → RETURN when payment says Return', () => {
    const result = reclassifyFromPayment(ORDER_STATUSES.DELIVERED, makePayment('Return'));
    expect(result).toBe(ORDER_STATUSES.RETURN);
  });

  it('overrides DELIVERED → EXCHANGE when payment says Exchange', () => {
    const result = reclassifyFromPayment(ORDER_STATUSES.DELIVERED, makePayment('Exchange'));
    expect(result).toBe(ORDER_STATUSES.EXCHANGE);
  });

  it('keeps DELIVERED when payment says Delivered', () => {
    const result = reclassifyFromPayment(ORDER_STATUSES.DELIVERED, makePayment('Delivered'));
    expect(result).toBe(ORDER_STATUSES.DELIVERED);
  });

  it('keeps CANCELLED when no payment row', () => {
    const result = reclassifyFromPayment(ORDER_STATUSES.CANCELLED, null);
    expect(result).toBe(ORDER_STATUSES.CANCELLED);
  });

  it('does not override RTO_COMPLETE with payment Delivered', () => {
    const result = reclassifyFromPayment(ORDER_STATUSES.RTO_COMPLETE, makePayment('Delivered'));
    expect(result).toBe(ORDER_STATUSES.RTO_COMPLETE);
  });

  it('applies Exchange status globally but limits Return overrides to DELIVERED orders', () => {
    expect(reclassifyFromPayment(ORDER_STATUSES.CANCELLED, makePayment('Return')))
      .toBe(ORDER_STATUSES.CANCELLED);
    expect(reclassifyFromPayment(ORDER_STATUSES.LOST, makePayment('Exchange')))
      .toBe(ORDER_STATUSES.EXCHANGE);
    expect(reclassifyFromPayment(ORDER_STATUSES.RTO_COMPLETE, makePayment('Return')))
      .toBe(ORDER_STATUSES.RTO_COMPLETE);
  });
});

describe('classifyOrders', () => {
  it('adds _status to each row', () => {
    const rows = [
      makeOrder('DELIVERED'),
      makeOrder('LOST'),
      makeOrder('CANCELLED'),
    ];
    const result = classifyOrders(rows);
    expect(result[0]._status).toBe(ORDER_STATUSES.DELIVERED);
    expect(result[1]._status).toBe(ORDER_STATUSES.LOST);
    expect(result[2]._status).toBe(ORDER_STATUSES.CANCELLED);
  });
});
