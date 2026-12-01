import { describe, it, expect } from 'vitest';
import { buildCostMap, getCost } from '../logic/costs/productCosts.js';

describe('buildCostMap', () => {
  const headers = ['SKU', 'Catalog ID', 'Cost'];

  it('builds exact, normalized, and catalog lookup indexes', () => {
    const rows = [{ SKU: 'SKU001', 'Catalog ID': 'CAT001', Cost: '150' }];
    const { costMap } = buildCostMap(rows, headers);
    expect(costMap.exactSku.SKU001).toBe(150);
    expect(costMap.normalizedSku.sku001).toBe(150);
    expect(costMap.catalogId.cat001).toBe(150);
  });

  it('parses comma-grouped currency values', () => {
    const rows = [{ SKU: 'SKU001', 'Catalog ID': 'CAT001', Cost: '₹1,250.50' }];
    const { costMap } = buildCostMap(rows, headers);
    expect(costMap.normalizedSku.sku001).toBe(1250.5);
  });

  it('handles a missing Cost column gracefully', () => {
    const { costMap } = buildCostMap([{ SKU: 'SKU001' }], ['SKU']);
    expect(costMap.exactSku).toEqual({});
    expect(costMap.normalizedSku).toEqual({});
  });

  it('skips rows with non-numeric cost', () => {
    const rows = [
      { SKU: 'SKU001', 'Catalog ID': 'CAT001', Cost: 'N/A' },
      { SKU: 'SKU002', 'Catalog ID': 'CAT002', Cost: '200' },
    ];
    const { costMap } = buildCostMap(rows, headers);
    expect(getCost('SKU001', '', costMap)).toBeNull();
    expect(getCost('SKU002', '', costMap)).toBe(200);
  });

  it('accepts Product Purchase Price and quantity-weights repeated costs', () => {
    const rows = [
      { SKU: 'Item-1', 'Product Purchase Price': '100', Quantity: '1' },
      { SKU: 'Item-1', 'Product Purchase Price': '200', Quantity: '3' },
    ];
    const { costMap } = buildCostMap(rows, ['SKU', 'Product Purchase Price', 'Quantity']);
    expect(getCost('item-1', '', costMap)).toBe(175);
  });

  it('prefers exact SKU, then punctuation-insensitive SKU, then Catalog ID', () => {
    const rows = [
      { SKU: 'Item-1', 'Catalog ID': 'CAT-1', Cost: '100' },
      { SKU: 'Item1', 'Catalog ID': 'CAT-2', Cost: '200' },
    ];
    const { costMap } = buildCostMap(rows, headers);
    expect(getCost('Item-1', 'CAT-2', costMap)).toBe(100);
    expect(getCost('ITEM-1', '', costMap)).toBeNull();
    expect(getCost('item/1', 'CAT-2', costMap)).toBe(200);
    expect(getCost('unknown', 'CAT-2', costMap)).toBe(200);
  });

  it('matches punctuation-insensitive SKUs when the normalized price is unambiguous', () => {
    const { costMap } = buildCostMap(
      [{ SKU: 'Item-1', Cost: 100 }],
      ['SKU', 'Cost']
    );
    expect(getCost('ITEM1', '', costMap)).toBe(100);
  });
});

describe('getCost', () => {
  it('matches the requested garbled SKU against its price-list SKU', () => {
    const { costMap } = buildCostMap(
      [{ SKU: 'S/£/M', 'Product Purchase Price': 275 }],
      ['SKU', 'Product Purchase Price']
    );
    expect(getCost('S/?/M', '', costMap)).toBe(275);
  });

  it('uses ? as one character when punctuation normalization cannot match', () => {
    const { costMap } = buildCostMap(
      [{ SKU: 'S1M', 'Product Purchase Price': 42 }],
      ['SKU', 'Product Purchase Price']
    );
    expect(getCost('S?M', '', costMap)).toBe(42);
  });

  it('accepts multiple wildcard matches only when their prices agree', () => {
    const { costMap } = buildCostMap(
      [
        { SKU: 'S1M', Cost: 42 },
        { SKU: 'S2M', Cost: 42 },
      ],
      ['SKU', 'Cost']
    );
    expect(getCost('S?M', '', costMap)).toBe(42);
  });

  it('rejects ambiguous wildcard prices and falls back to Catalog ID', () => {
    const { costMap } = buildCostMap(
      [
        { SKU: 'S1M', 'Catalog ID': 'CAT-1', Cost: 42 },
        { SKU: 'S2M', 'Catalog ID': 'CAT-1', Cost: 84 },
      ],
      ['SKU', 'Catalog ID', 'Cost']
    );
    expect(getCost('S?M', 'CAT-1', costMap)).toBe(63);
    expect(getCost('S?M', 'OTHER', costMap)).toBeNull();
  });

  it('returns null when neither SKU nor Catalog ID is found', () => {
    expect(getCost('UNKNOWN_SKU', 'UNKNOWN_CAT', {})).toBeNull();
    expect(getCost('SKU001', 'CAT001', { sku001: 100 })).toBe(100);
  });
});
