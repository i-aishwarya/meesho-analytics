import { parseAmount } from '../numbers.js';

const COLUMN_ALIASES = {
  sku: ['sku', 'supplier sku', 'product sku', 'sku code'],
  catalog: ['catalog id'],
  cost: [
    'product purchase price',
    'product purchase cost',
    'purchase cost',
    'purchase price',
    'product cost',
    'cost price',
    'unit cost',
    'cost',
    'buying price',
    'price',
  ],
  quantity: ['quantity', 'qty'],
};

function normalizeHeader(value) {
  return String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

function normalizeKey(value) {
  return String(value ?? '').trim().toLowerCase();
}

export function normalizeSku(value) {
  return String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

function findColumn(headers, candidates) {
  const normalizedHeaders = headers.map(normalizeHeader);
  for (const candidate of candidates) {
    const index = normalizedHeaders.indexOf(normalizeHeader(candidate));
    if (index !== -1) return headers[index];
  }
  return null;
}

function resolveColumn(headers, requested, candidates) {
  if (!requested) return null;
  const exact = headers.find((header) => header === requested);
  return exact || findColumn(headers, candidates);
}

function addWeightedCost(index, key, cost, quantity) {
  if (!key) return;
  const current = index.get(key) || { total: 0, quantity: 0 };
  current.total += cost * quantity;
  current.quantity += quantity;
  index.set(key, current);
}

function finalizeCosts(index) {
  return Object.fromEntries(
    Array.from(index, ([key, value]) => [key, value.total / value.quantity])
  );
}

/**
 * Build lookup indexes for exact SKUs, punctuation-insensitive SKUs, and catalog IDs.
 */
export function buildCostMap(rows, headers, explicitMapping = null) {
  const skuCol = explicitMapping
    ? resolveColumn(headers, explicitMapping.skuCol, COLUMN_ALIASES.sku)
    : findColumn(headers, COLUMN_ALIASES.sku);
  const catalogCol = explicitMapping
    ? resolveColumn(headers, explicitMapping.catalogCol, COLUMN_ALIASES.catalog)
    : findColumn(headers, COLUMN_ALIASES.catalog);
  const costCol = explicitMapping
    ? resolveColumn(headers, explicitMapping.costCol, COLUMN_ALIASES.cost)
    : findColumn(headers, COLUMN_ALIASES.cost);
  const quantityCol = findColumn(headers, COLUMN_ALIASES.quantity);
  const exactSkuCosts = new Map();
  const catalogCosts = new Map();

  if (!costCol) {
    return {
      costMap: { exactSku: {}, normalizedSku: {}, catalogId: {}, skuEntries: [] },
      skuCol,
      catalogCol,
      costCol,
    };
  }

  for (const row of rows) {
    const cost = parseAmount(row[costCol]);
    if (cost === null) continue;
    const parsedQuantity = quantityCol ? parseAmount(row[quantityCol]) : null;
    const quantity = parsedQuantity === null ? 1 : parsedQuantity;
    if (quantity <= 0) continue;

    const sku = skuCol ? String(row[skuCol] ?? '').trim() : '';
    const catalogId = catalogCol ? normalizeKey(row[catalogCol]) : '';
    if (sku) {
      addWeightedCost(exactSkuCosts, sku, cost, quantity);
    }
    if (catalogId) addWeightedCost(catalogCosts, catalogId, cost, quantity);
  }

  const exactSku = finalizeCosts(exactSkuCosts);
  const normalizedSkuGroups = new Map();
  for (const [sku, cost] of Object.entries(exactSku)) {
    const key = normalizeSku(sku);
    if (!key) continue;
    const prices = normalizedSkuGroups.get(key) || new Set();
    prices.add(cost);
    normalizedSkuGroups.set(key, prices);
  }
  const normalizedSku = Object.fromEntries(
    Array.from(normalizedSkuGroups)
      .filter(([, prices]) => prices.size === 1)
      .map(([key, prices]) => [key, prices.values().next().value])
  );
  return {
    costMap: {
      exactSku,
      normalizedSku,
      catalogId: finalizeCosts(catalogCosts),
      skuEntries: Object.entries(exactSku).map(([sku, value]) => ({ sku, cost: value })),
    },
    skuCol,
    catalogCol,
    costCol,
  };
}

function hasValue(index, key) {
  return Boolean(index && Object.prototype.hasOwnProperty.call(index, key));
}

function wildcardSkuMatches(orderSku, skuEntries) {
  const pattern = Array.from(orderSku).map((character) => (
    character === '?' ? '[\\s\\S]' : character.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  )).join('');
  const matcher = new RegExp(`^${pattern}$`, 'i');
  const matches = skuEntries.filter((entry) => matcher.test(entry.sku));
  if (matches.length === 0) return null;
  const prices = new Set(matches.map((entry) => entry.cost));
  return prices.size === 1 ? matches[0].cost : null;
}

/**
 * Look up by exact SKU, normalized SKU, unambiguous '?' wildcard, then Catalog ID.
 */
export function getCost(sku, catalogId, costMap = {}) {
  if (!costMap || typeof costMap !== 'object') return null;
  const exactSku = String(sku ?? '').trim();
  const normalizedSku = normalizeSku(exactSku);
  const catalogKey = normalizeKey(catalogId);

  if (exactSku && hasValue(costMap.exactSku, exactSku)) return costMap.exactSku[exactSku];
  if (normalizedSku && hasValue(costMap.normalizedSku, normalizedSku)) {
    return costMap.normalizedSku[normalizedSku];
  }

  if (exactSku.includes('?') && Array.isArray(costMap.skuEntries)) {
    const wildcardCost = wildcardSkuMatches(exactSku, costMap.skuEntries);
    if (wildcardCost !== null) return wildcardCost;
  }

  if (catalogKey && hasValue(costMap.catalogId, catalogKey)) return costMap.catalogId[catalogKey];

  const hasIndexes = ['exactSku', 'normalizedSku', 'catalogId', 'skuEntries']
    .some((key) => Object.prototype.hasOwnProperty.call(costMap, key));
  if (hasIndexes) return null;

  // Support previously stored and directly supplied flat cost maps.
  const legacySkuKey = normalizeKey(exactSku);
  const legacyNormalizedSkuKey = normalizeSku(exactSku);
  if (hasValue(costMap, exactSku)) return costMap[exactSku];
  if (hasValue(costMap, legacySkuKey)) return costMap[legacySkuKey];
  if (hasValue(costMap, legacyNormalizedSkuKey)) return costMap[legacyNormalizedSkuKey];
  if (hasValue(costMap, catalogKey)) return costMap[catalogKey];
  return null;
}
