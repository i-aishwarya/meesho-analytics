import { ORDER_STATUSES } from './orders/orderClassification.js';
import { getCost } from './costs/productCosts.js';
import { calcPackagingCost } from './costs/packaging.js';
import { calcSkuProfitLoss } from './skuProfitLoss.js';
import { parseAmount } from './numbers.js';
import { getMonthKey, summarizePaymentsByMonth } from './payments/paymentMonth.js';

const COST_STATUSES = new Set([ORDER_STATUSES.DELIVERED, ORDER_STATUSES.EXCHANGE]);

function sumPaymentFields(payment, names) {
  return Object.keys(payment || {}).reduce((sum, key) => {
    const duplicateBase = key.replace(/_\d+$/, '');
    if (!names.includes(key) && !names.includes(duplicateBase)) return sum;
    return sum + (parseAmount(payment[key]) ?? 0);
  }, 0);
}

function getQuantity(order) {
  const quantity = parseAmount(order.Quantity);
  return quantity !== null && quantity > 0 ? quantity : 1;
}

function getTimestamp(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.getTime();
  if (typeof value === 'number' && Number.isFinite(value)) return (value - 25569) * 86400000;
  const timestamp = Date.parse(String(value ?? '').trim());
  return Number.isNaN(timestamp) ? null : timestamp;
}

function calculateSettlementTrend(joinedOrders, paymentTransactions) {
  const orderIds = new Set(joinedOrders.map((order) => String(order['Sub Order No'] ?? '').trim()));
  const weeks = new Map();

  for (const payment of paymentTransactions) {
    if (!orderIds.has(String(payment['Sub Order No'] ?? '').trim())) continue;
    const timestamp = getTimestamp(payment['Payment Date']);
    if (timestamp === null) continue;

    const date = new Date(timestamp);
    const day = date.getDay() || 7;
    const thursday = new Date(date);
    thursday.setDate(date.getDate() + 4 - day);
    const year = thursday.getFullYear();
    const yearStart = new Date(year, 0, 1);
    const weekNumber = Math.ceil(((thursday - yearStart) / 86400000 + 1) / 7);
    const weekKey = `${year}-W${String(weekNumber).padStart(2, '0')}`;
    const week = `W${weekNumber}`;
    const current = weeks.get(weekKey) || { week, revenue: 0, count: 0 };
    current.revenue += parseAmount(payment['Final Settlement Amount']) ?? 0;
    current.count++;
    weeks.set(weekKey, current);
  }

  return Array.from(weeks.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, week]) => week);
}

export function calcProfitLoss({
  joinedOrders = [],
  costMap = {},
  packagingConfig,
  adsCost = [],
  recovery = [],
  paymentTransactions = [],
  selectedOrderMonth = null,
}) {
  const statusCounts = {};
  const paymentStatusCounts = {
    PAID: 0,
    ZERO_SETTLEMENT: 0,
    DEDUCTED: 0,
    PENDING: 0,
    NOT_APPLICABLE: 0,
  };
  let deliveredCount = 0;
  let rtoCount = 0;
  let cancelledCount = 0;
  let returnCount = 0;
  let exchangeCount = 0;
  let lostCount = 0;
  let settlement = 0;
  let sales = 0;
  let salesReturned = 0;
  let shipping = 0;
  let returnShipping = 0;
  let tcsTds = 0;
  let paymentRecoveryCompensation = 0;
  let affiliateFees = 0;
  let cogs = 0;
  let pendingCogs = 0;
  let cogsUnknownCount = 0;
  let packagingOrderCount = 0;
  let pendingDeliveredCount = 0;
  const missingSkuMap = new Map();
  const pendingPaymentCount = joinedOrders.filter(
    (order) => !order._hasPayment && order._finalStatus !== ORDER_STATUSES.CANCELLED
  ).length;

  for (const order of joinedOrders) {
    const status = order._finalStatus;
    statusCounts[status] = (statusCounts[status] || 0) + 1;

    if (status === ORDER_STATUSES.DELIVERED) deliveredCount++;
    if (status === ORDER_STATUSES.RTO_COMPLETE || status === ORDER_STATUSES.RTO_LOCKED) rtoCount++;
    if (status === ORDER_STATUSES.CANCELLED) cancelledCount++;
    if (status === ORDER_STATUSES.RETURN) returnCount++;
    if (status === ORDER_STATUSES.EXCHANGE) exchangeCount++;
    if (status === ORDER_STATUSES.LOST) lostCount++;

    if (order._payment) {
      const payment = order._payment;
      const orderSettlement = sumPaymentFields(payment, ['Final Settlement Amount']);
      settlement += orderSettlement;

      if (orderSettlement > 0) paymentStatusCounts.PAID++;
      else if (orderSettlement < 0) paymentStatusCounts.DEDUCTED++;
      else paymentStatusCounts.ZERO_SETTLEMENT++;

      sales += sumPaymentFields(payment, ['Total Sale Amount (Incl. Shipping & GST)']);
      salesReturned += sumPaymentFields(payment, ['Total Sale Return Amount (Incl. Shipping & GST)']);
      shipping += sumPaymentFields(payment, ['Shipping Charge (Incl. GST)']);
      returnShipping += sumPaymentFields(payment, ['Return Shipping Charge (Incl. GST)']);
      tcsTds += sumPaymentFields(payment, ['TCS', 'TDS']);
      paymentRecoveryCompensation += sumPaymentFields(payment, ['Recovery', 'Compensation', 'Claims']);
      affiliateFees += sumPaymentFields(payment, ['Affiliate Fee']);

      if (status !== ORDER_STATUSES.CANCELLED) packagingOrderCount++;
    } else if (status === ORDER_STATUSES.CANCELLED) {
      paymentStatusCounts.NOT_APPLICABLE++;
    } else {
      paymentStatusCounts.PENDING++;
    }

    if (!COST_STATUSES.has(status)) continue;
    const quantity = getQuantity(order);
    const cost = getCost(order.SKU, order['Catalog ID'], costMap);
    if (order._hasPayment) {
      if (cost === null) {
        cogsUnknownCount++;
        const missingSku = String(order.SKU || order['Catalog ID'] || 'Unknown').trim();
        missingSkuMap.set(missingSku.toLowerCase(), missingSku);
      } else {
        cogs += cost * quantity;
      }
    } else if (status === ORDER_STATUSES.DELIVERED && cost !== null) {
      pendingCogs += cost * quantity;
    }
    if (status === ORDER_STATUSES.DELIVERED && !order._hasPayment) pendingDeliveredCount++;
  }

  const otherSettlementAdjustments = settlement
    - sales
    - salesReturned
    - shipping
    - returnShipping
    - tcsTds
    - paymentRecoveryCompensation
    - affiliateFees;
  const settlementBreakdown = {
    sales,
    salesReturned,
    shipping,
    returnShipping,
    tcsTds,
    recoveryCompensation: paymentRecoveryCompensation,
    affiliateFees,
    otherAdjustments: otherSettlementAdjustments,
    total: settlement,
  };

  const packaging = packagingConfig?.mode === 'per-parcel'
    ? calcPackagingCost(packagingConfig, packagingOrderCount)
    : calcPackagingCost(packagingConfig, 0);
  const orderMonths = Array.from(new Set(
    joinedOrders.map((order) => getMonthKey(order['Order Date'])).filter(Boolean)
  )).sort();
  const activeOrderMonth = orderMonths.includes(selectedOrderMonth)
    ? selectedOrderMonth
    : orderMonths[orderMonths.length - 1] || null;
  const isActiveMonth = (row) => !activeOrderMonth || getMonthKey(row.date) === activeOrderMonth;
  const selectedAdsCost = adsCost.filter(isActiveMonth);
  const selectedRecovery = recovery.filter(isActiveMonth);
  const adSpend = selectedAdsCost.reduce((sum, row) => sum + Math.abs(parseAmount(row.amount) ?? 0), 0);
  const recoveryTotal = selectedRecovery.reduce((sum, row) => sum + (parseAmount(row.amount) ?? 0), 0);
  const excludedAdsCost = activeOrderMonth
    ? adsCost.filter((row) => !isActiveMonth(row)).reduce((sum, row) => sum + Math.abs(parseAmount(row.amount) ?? 0), 0)
    : 0;
  const excludedRecoveryTotal = activeOrderMonth
    ? recovery.filter((row) => !isActiveMonth(row)).reduce((sum, row) => sum + (parseAmount(row.amount) ?? 0), 0)
    : 0;
  const netProfit = settlement - cogs - packaging - adSpend + recoveryTotal;
  const profitMargin = settlement > 0 ? (netProfit / settlement) * 100 : 0;
  const missingCostSkus = Array.from(missingSkuMap.values()).filter(Boolean).sort();
  const matchedOrderCount = joinedOrders.filter((order) => order._hasPayment).length;
  const paymentMonthSummary = summarizePaymentsByMonth({
    joinedOrders,
    paymentTransactions,
    adsCost,
    recovery,
  });

  return {
    revenue: settlement,
    settlement,
    settlementBreakdown,
    orderMonths,
    selectedOrderMonth: activeOrderMonth,
    cogs,
    cogsUnknownCount,
    pendingCogs,
    pendingDeliveredCount,
    missingCostSkus,
    isProfitComplete: missingCostSkus.length === 0,
    packaging,
    packagingOrderCount,
    adSpend,
    adSpendRowCount: selectedAdsCost.length,
    excludedAdsCost,
    recoveryTotal,
    recoveryRowCount: selectedRecovery.length,
    excludedRecoveryTotal,
    netProfit,
    profitMargin,
    deliveredCount,
    deliveredPercent: joinedOrders.length ? (deliveredCount / joinedOrders.length) * 100 : 0,
    rtoCount,
    rtoPercent: joinedOrders.length ? (rtoCount / joinedOrders.length) * 100 : 0,
    cancelledCount,
    cancelledPercent: joinedOrders.length ? (cancelledCount / joinedOrders.length) * 100 : 0,
    returnCount,
    returnPercent: joinedOrders.length ? (returnCount / joinedOrders.length) * 100 : 0,
    exchangeCount,
    exchangePercent: joinedOrders.length ? (exchangeCount / joinedOrders.length) * 100 : 0,
    lostCount,
    lostPercent: joinedOrders.length ? (lostCount / joinedOrders.length) * 100 : 0,
    totalOrders: joinedOrders.length,
    matchedOrderCount,
    pendingPaymentCount,
    paymentStatusCounts,
    statusCounts,
    paymentMonthSummary,
    settlementTrend: calculateSettlementTrend(joinedOrders, paymentTransactions),
    skuData: calcSkuProfitLoss(joinedOrders, costMap, packagingConfig),
  };
}
