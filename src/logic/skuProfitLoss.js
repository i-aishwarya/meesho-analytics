import { ORDER_STATUSES } from './orders/orderClassification.js';
import { getCost } from './costs/productCosts.js';
import { calcPackagingCost } from './costs/packaging.js';
import { parseAmount } from './numbers.js';

const COST_STATUSES = new Set([ORDER_STATUSES.DELIVERED, ORDER_STATUSES.EXCHANGE]);

function getQuantity(order) {
  const quantity = parseAmount(order.Quantity);
  return quantity !== null && quantity > 0 ? quantity : 1;
}

/**
 * Calculate per-SKU settlement less matched product and packaging costs.
 */
export function calcSkuProfitLoss(joinedOrders, costMap = {}, packagingConfig = null) {
  const groups = new Map();

  for (const order of joinedOrders) {
    if (!order._hasPayment) continue;

    const catalogId = String(order['Catalog ID'] ?? '').trim() || 'Unknown';
    const sku = String(order.SKU ?? '').trim();
    if (!groups.has(catalogId)) {
      groups.set(catalogId, {
        catalogId,
        sku: sku || catalogId,
        orderCount: 0,
        settlement: 0,
        revenue: 0,
        cogs: 0,
        packagingOrderCount: 0,
        packaging: 0,
        hasMissingCost: false,
      });
    }

    const group = groups.get(catalogId);
    group.orderCount++;
    const settlement = parseAmount(order._payment['Final Settlement Amount']) ?? 0;
    group.settlement += settlement;
    group.revenue += settlement;
    if (order._finalStatus !== ORDER_STATUSES.CANCELLED) group.packagingOrderCount++;

    if (!COST_STATUSES.has(order._finalStatus)) continue;
    const cost = getCost(sku, catalogId, costMap);
    if (cost === null) {
      group.hasMissingCost = true;
    } else {
      group.cogs += cost * getQuantity(order);
    }
  }

  const totalSkuOrders = Array.from(groups.values())
    .reduce((sum, group) => sum + group.orderCount, 0);
  const monthlyPackaging = packagingConfig?.mode === 'monthly'
    ? calcPackagingCost(packagingConfig, 0)
    : 0;

  return Array.from(groups.values())
    .map((group) => {
      group.packaging = packagingConfig?.mode === 'per-parcel'
        ? calcPackagingCost(packagingConfig, group.packagingOrderCount)
        : totalSkuOrders > 0
          ? monthlyPackaging * group.orderCount / totalSkuOrders
          : 0;
      const netProfit = group.hasMissingCost
        ? null
        : group.settlement - group.cogs - group.packaging;
      return {
        ...group,
        netProfit,
        profitMargin: netProfit !== null && group.settlement > 0 && group.cogs > 0
          ? (netProfit / group.settlement) * 100
          : null,
      };
    })
    .sort((a, b) => (b.netProfit ?? -Infinity) - (a.netProfit ?? -Infinity));
}
