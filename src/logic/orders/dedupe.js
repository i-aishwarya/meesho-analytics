/**
 * Deduplicate order rows by Sub Order No.
 * When duplicates exist, keeps the FIRST occurrence.
 * Returns { uniqueRows, duplicates } where duplicates holds all non-kept rows.
 */
export function deduplicateOrders(rows) {
  const seen = new Set();
  const uniqueRows = [];
  const duplicates = [];

  for (const row of rows) {
    const key = String(row['Sub Order No'] ?? '').trim();
    if (!key) {
      uniqueRows.push(row);
      continue;
    }
    if (seen.has(key)) {
      duplicates.push(row);
      continue;
    }
    seen.add(key);
    uniqueRows.push(row);
  }

  return { uniqueRows, duplicates };
}
