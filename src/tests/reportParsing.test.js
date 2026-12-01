import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { parseCostFile, parseOrderCsv } from '../logic/reportParsing.js';
import { buildCostMap, getCost } from '../logic/costs/productCosts.js';

describe('report parsing', () => {
  it('keeps order IDs and ISO dates as raw CSV strings and normalizes Meesho price headers', async () => {
    const csv = [
      'Reason for Credit Entry,Sub Order No,Catalog ID,Order Date,SKU,Quantity,Supplier Discounted Price (Incl GST and Commision)',
      'DELIVERED,1000000000000000001,00042,2026-09-01,sku-a,2,"₹1,250.50"',
    ].join('\n');
    const file = new File([csv], 'orders.csv', { type: 'text/csv' });
    const { headers, rows } = await parseOrderCsv(file);

    expect(headers).toContain('Supplier Discounted Price');
    expect(rows[0]['Sub Order No']).toBe('1000000000000000001');
    expect(rows[0]['Catalog ID']).toBe('00042');
    expect(rows[0]['Order Date']).toBe('2026-09-01');
  });

  it('detects a cost-file header below a preamble row', async () => {
    const csv = [
      'Product cost report',
      'Supplier SKU,Catalog ID,Purchase Price,Quantity',
      'SKU-1,CAT-1,125.50,2',
    ].join('\n');
    const file = new File([csv], 'costs.csv', { type: 'text/csv' });
    const { headers, rows } = await parseCostFile(file);

    expect(headers).toEqual(['Supplier SKU', 'Catalog ID', 'Purchase Price', 'Quantity']);
    expect(rows).toEqual([{ 'Supplier SKU': 'SKU-1', 'Catalog ID': 'CAT-1', 'Purchase Price': '125.50', Quantity: '2' }]);
  });

  it('loads a two-column Product Purchase Price list and matches a garbled SKU', async () => {
    const csv = ['SKU,Product Purchase Price', 'S/£/M,275'].join('\n');
    const file = new File([csv], 'prices.csv', { type: 'text/csv' });
    const { headers, rows } = await parseCostFile(file);
    const { costMap } = buildCostMap(rows, headers);

    expect(headers).toEqual(['SKU', 'Product Purchase Price']);
    expect(getCost('S/?/M', '', costMap)).toBe(275);
  });

  it('detects a non-first-row header in an XLSX cost file', async () => {
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([
      ['Product cost catalog'],
      ['Product SKU', 'Catalog ID', 'Unit Cost', 'Quantity'],
      ['SKU-2', 'CAT-2', 75, 2],
    ]);
    XLSX.utils.book_append_sheet(workbook, sheet, 'Costs');
    const bytes = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' });
    const file = new File([bytes], 'costs.xlsx');
    const { headers, rows } = await parseCostFile(file);

    expect(headers).toEqual(['Product SKU', 'Catalog ID', 'Unit Cost', 'Quantity']);
    expect(rows[0]['Product SKU']).toBe('SKU-2');
  });
});
