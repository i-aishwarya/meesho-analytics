import { describe, it, expect } from 'vitest';
import { calcSkuProfitLoss } from '../logic/skuProfitLoss.js';
import { ORDER_STATUSES } from '../logic/orders/orderClassification.js';

const makeOrder = (catalogId, sku, settlement, finalStatus = ORDER_STATUSES.DELIVERED, quantity = 1, paid = true) => ({
  'Sub Order No': `ORD_${catalogId}_${Math.random()}`,
  SKU: sku,
  'Catalog ID': catalogId,
  Quantity: quantity,
  _finalStatus: finalStatus,
  _hasPayment: paid,
  _payment: paid ? { 'Final Settlement Amount': settlement } : null,
});

describe('calcSkuProfitLoss', () => {
  it('groups by Catalog ID and uses matched settlement minus quantity-based COGS', () => {
    const orders = [
      makeOrder('CAT001', 'Unreliable SKU', 300, ORDER_STATUSES.DELIVERED, 2),
      makeOrder('CAT001', 'Other SKU', 300),
    ];
    const result = calcSkuProfitLoss(orders, { 'cat001': 100 });
    expect(result).toHaveLength(1);
    expect(result[0].catalogId).toBe('CAT001');
    expect(result[0].orderCount).toBe(2);
    expect(result[0].settlement).toBe(600);
    expect(result[0].cogs).toBe(300);
    expect(result[0].netProfit).toBe(300);
  });

  it('marks hasMissingCost true when cost is unknown', () => {
    const result = calcSkuProfitLoss([makeOrder('CAT_UNKNOWN', 'SKU_UNKNOWN', 300)], {});
    expect(result[0].hasMissingCost).toBe(true);
    expect(result[0].cogs).toBe(0);
    expect(result[0].netProfit).toBeNull();
    expect(result[0].profitMargin).toBeNull();
  });

  it('includes paid settlements across statuses but applies COGS only to delivered/exchange orders', () => {
    const orders = [
      makeOrder('CAT001', 'SKU001', 300, ORDER_STATUSES.EXCHANGE),
      makeOrder('CAT002', 'SKU002', 300, ORDER_STATUSES.DELIVERED, 1, false),
      makeOrder('CAT003', 'SKU003', 300, ORDER_STATUSES.RTO_COMPLETE),
    ];
    const result = calcSkuProfitLoss(orders, {});
    expect(result).toHaveLength(2);
    expect(result.map((row) => row.catalogId)).toContain('CAT001');
    expect(result.map((row) => row.catalogId)).toContain('CAT003');
    expect(result.find((row) => row.catalogId === 'CAT003').hasMissingCost).toBe(false);
  });

  it('calculates margin against settlement', () => {
    const result = calcSkuProfitLoss(
      [makeOrder('CAT001', 'SKU001', 400)],
      { 'cat001': 100 }
    );
    expect(result[0].profitMargin).toBeCloseTo(75, 1);
  });

  it('does not report a 100% margin when the product cost is zero', () => {
    const result = calcSkuProfitLoss(
      [makeOrder('CAT001', 'SKU001', 400)],
      { 'cat001': 0 }
    );
    expect(result[0].netProfit).toBe(400);
    expect(result[0].profitMargin).toBeNull();
  });

  it('sorts results by net profit descending', () => {
    const orders = [
      makeOrder('LOW', 'S1', 100),
      makeOrder('HIGH', 'S2', 500),
      makeOrder('MID', 'S3', 300),
    ];
    const result = calcSkuProfitLoss(orders, { low: 10, high: 10, mid: 10 });
    expect(result[0].catalogId).toBe('HIGH');
    expect(result[1].catalogId).toBe('MID');
    expect(result[2].catalogId).toBe('LOW');
  });

  it('subtracts per-parcel packaging from per-SKU profit', () => {
    const result = calcSkuProfitLoss(
      [makeOrder('CAT001', 'SKU001', 300)],
      { cat001: 100 },
      { mode: 'per-parcel', value: 15 }
    );
    expect(result[0].packaging).toBe(15);
    expect(result[0].netProfit).toBe(185);
  });

  it('allocates a monthly packaging total across paid SKU orders', () => {
    const orders = [
      makeOrder('CAT001', 'SKU001', 300),
      makeOrder('CAT001', 'SKU001', 300),
      makeOrder('CAT002', 'SKU002', 300),
    ];
    const result = calcSkuProfitLoss(
      orders,
      { cat001: 100, cat002: 100 },
      { mode: 'monthly', value: 30 }
    );
    expect(result.find((row) => row.catalogId === 'CAT001').packaging).toBe(20);
    expect(result.find((row) => row.catalogId === 'CAT002').packaging).toBe(10);
  });

  it('returns empty array when no paid orders exist', () => {
    const orders = [makeOrder('CAT001', 'SKU001', 300, ORDER_STATUSES.CANCELLED, 1, false)];
    expect(calcSkuProfitLoss(orders, {})).toHaveLength(0);
  });
});
