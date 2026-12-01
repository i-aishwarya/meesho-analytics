import { describe, it, expect } from 'vitest';
import { deduplicateOrders } from '../logic/orders/dedupe.js';

describe('deduplicateOrders', () => {
  it('passes through unique rows unchanged', () => {
    const rows = [
      { 'Sub Order No': 'A001' },
      { 'Sub Order No': 'A002' },
      { 'Sub Order No': 'A003' },
    ];
    const { uniqueRows, duplicates } = deduplicateOrders(rows);
    expect(uniqueRows).toHaveLength(3);
    expect(duplicates).toHaveLength(0);
  });

  it('deduplicates 6 duplicates — keeps first occurrence', () => {
    const rows = [
      { 'Sub Order No': 'DUP001', value: 'first' },
      { 'Sub Order No': 'DUP001', value: 'second' },
      { 'Sub Order No': 'DUP002', value: 'first' },
      { 'Sub Order No': 'DUP002', value: 'second' },
      { 'Sub Order No': 'DUP003', value: 'first' },
      { 'Sub Order No': 'DUP003', value: 'second' },
      { 'Sub Order No': 'DUP004', value: 'first' },
      { 'Sub Order No': 'DUP004', value: 'second' },
      { 'Sub Order No': 'DUP005', value: 'first' },
      { 'Sub Order No': 'DUP005', value: 'second' },
      { 'Sub Order No': 'DUP006', value: 'first' },
      { 'Sub Order No': 'DUP006', value: 'second' },
      { 'Sub Order No': 'UNIQUE001' },
    ];
    const { uniqueRows, duplicates } = deduplicateOrders(rows);
    expect(uniqueRows).toHaveLength(7); // 6 unique dup IDs + 1 unique
    expect(duplicates).toHaveLength(6); // 6 displaced first-occurrences

    // Keep the first occurrence from the order report.
    const dup1 = uniqueRows.find((r) => r['Sub Order No'] === 'DUP001');
    expect(dup1.value).toBe('first');
    expect(duplicates[0].value).toBe('second');
  });

  it('handles rows with empty Sub Order No gracefully', () => {
    const rows = [
      { 'Sub Order No': '' },
      { 'Sub Order No': 'A001' },
    ];
    const { uniqueRows, duplicates } = deduplicateOrders(rows);
    expect(uniqueRows).toHaveLength(2);
    expect(duplicates).toHaveLength(0);
  });

  it('simulates real data: 3377 rows with 6 duplicates → 3371 unique', () => {
    const rows = [];
    for (let i = 1; i <= 3371; i++) {
      rows.push({ 'Sub Order No': `ORD${i.toString().padStart(5, '0')}` });
    }
    // Add 6 duplicates
    rows.push({ 'Sub Order No': 'ORD00001', value: 'dup' });
    rows.push({ 'Sub Order No': 'ORD00002', value: 'dup' });
    rows.push({ 'Sub Order No': 'ORD00003', value: 'dup' });
    rows.push({ 'Sub Order No': 'ORD00004', value: 'dup' });
    rows.push({ 'Sub Order No': 'ORD00005', value: 'dup' });
    rows.push({ 'Sub Order No': 'ORD00006', value: 'dup' });

    const { uniqueRows, duplicates } = deduplicateOrders(rows);
    expect(uniqueRows).toHaveLength(3371);
    expect(duplicates).toHaveLength(6);
  });
});
