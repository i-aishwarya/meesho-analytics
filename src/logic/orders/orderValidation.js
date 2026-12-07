/**
 * Validate that an order CSV has all required columns.
 * Returns { valid, missingColumns }.
 */

const REQUIRED_COLUMNS = [
  'Sub Order No',
  'Order Date',
  'Reason for Credit Entry',
  'Supplier Discounted Price',
  'Catalog ID',
];

export function validateOrderColumns(headers) {
  const missingColumns = REQUIRED_COLUMNS.filter(
    (col) => !headers.includes(col)
  );
  return {
    valid: missingColumns.length === 0,
    missingColumns,
  };
}
