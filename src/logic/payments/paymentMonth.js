import { parseAmount } from '../numbers.js';

const UNKNOWN_MONTH = 'unknown';

export function getMonthKey(value) {
  let date;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'number' && Number.isFinite(value)) {
    date = new Date(Date.UTC(1899, 11, 30) + value * 86400000);
  } else {
    const text = String(value ?? '').trim();
    if (!text) return null;

    const yearFirst = text.match(/^(\d{4})[-/](\d{1,2})[-/]\d{1,2}/);
    if (yearFirst) {
      const month = Number(yearFirst[2]);
      return month >= 1 && month <= 12
        ? `${yearFirst[1]}-${String(month).padStart(2, '0')}`
        : null;
    }

    const dayFirst = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
    if (dayFirst) {
      const month = Number(dayFirst[2]);
      if (month < 1 || month > 12) return null;
      const year = dayFirst[3].length === 2 ? `20${dayFirst[3]}` : dayFirst[3];
      return `${year}-${String(month).padStart(2, '0')}`;
    }

    const timestamp = Date.parse(text);
    if (Number.isNaN(timestamp)) return null;
    date = new Date(timestamp);
  }

  if (Number.isNaN(date.getTime())) return null;
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function sumFields(row, fields) {
  return Object.keys(row || {}).reduce((sum, key) => {
    const baseKey = key.replace(/_\d+$/, '');
    if (!fields.includes(key) && !fields.includes(baseKey)) return sum;
    return sum + (parseAmount(row[key]) ?? 0);
  }, 0);
}

function createMonth(key) {
  const label = key === UNKNOWN_MONTH
    ? 'Date unavailable'
    : new Intl.DateTimeFormat('en-US', {
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(`${key}-01T00:00:00Z`));
  return {
    key,
    month: label,
    orders: new Set(),
    sales: 0,
    salesReturned: 0,
    shippingAndReturnShipping: 0,
    tcsTds: 0,
    recoveries: 0,
    settlement: 0,
    adsCost: 0,
    recoverySheetTotal: 0,
  };
}

function getMonth(months, value) {
  const key = getMonthKey(value) || UNKNOWN_MONTH;
  if (!months.has(key)) months.set(key, createMonth(key));
  return months.get(key);
}

function addPayment(month, row, orderId) {
  if (orderId) month.orders.add(orderId);
  month.sales += sumFields(row, ['Total Sale Amount (Incl. Shipping & GST)']);
  month.salesReturned += sumFields(row, ['Total Sale Return Amount (Incl. Shipping & GST)']);
  month.shippingAndReturnShipping += sumFields(row, [
    'Shipping Charge (Incl. GST)',
    'Return Shipping Charge (Incl. GST)',
  ]);
  month.tcsTds += sumFields(row, ['TCS', 'TDS']);
  month.recoveries += sumFields(row, ['Recovery', 'Compensation', 'Claims']);
  month.settlement += sumFields(row, ['Final Settlement Amount']);
}

function compareMonthKeys(a, b) {
  if (a === UNKNOWN_MONTH) return 1;
  if (b === UNKNOWN_MONTH) return -1;
  return a.localeCompare(b);
}

export function summarizePaymentsByMonth({
  joinedOrders = [],
  paymentTransactions = [],
  adsCost = [],
  recovery = [],
}) {
  const matchedOrders = new Map(
    joinedOrders
      .filter((order) => order._hasPayment)
      .map((order) => [String(order['Sub Order No'] ?? '').trim(), order])
      .filter(([id]) => id)
  );
  const months = new Map();
  const transactionOrderIds = new Set();

  for (const transaction of paymentTransactions) {
    const orderId = String(transaction['Sub Order No'] ?? '').trim();
    if (!matchedOrders.has(orderId)) continue;
    transactionOrderIds.add(orderId);
    addPayment(getMonth(months, transaction['Payment Date']), transaction, orderId);
  }

  for (const [orderId, order] of matchedOrders) {
    if (transactionOrderIds.has(orderId)) continue;
    addPayment(getMonth(months, order._payment?.['Payment Date']), order._payment || {}, orderId);
  }

  for (const row of adsCost) {
    getMonth(months, row.date).adsCost += Math.abs(parseAmount(row.amount) ?? 0);
  }
  for (const row of recovery) {
    getMonth(months, row.date).recoverySheetTotal += parseAmount(row.amount) ?? 0;
  }

  const rows = Array.from(months.values())
    .sort((a, b) => compareMonthKeys(a.key, b.key))
    .map((month) => {
      const { orders, ...values } = month;
      return {
        ...values,
        ordersPaid: orders.size,
        percentOfTotal: 0,
        cashReceivedAfterAdsAndRecovery: month.settlement - month.adsCost + month.recoverySheetTotal,
      };
    });
  const settlementTotal = rows.reduce((sum, row) => sum + row.settlement, 0);
  const totalAdsCost = rows.reduce((sum, row) => sum + row.adsCost, 0);
  const totalRecoverySheet = rows.reduce((sum, row) => sum + row.recoverySheetTotal, 0);

  return {
    rows: rows.map((row) => ({
      ...row,
      percentOfTotal: settlementTotal !== 0 ? (row.settlement / settlementTotal) * 100 : 0,
    })),
    settlementTotal,
    totalOrdersPaid: matchedOrders.size,
    totalAdsCost,
    totalRecoverySheet,
    totalCashReceivedAfterAdsAndRecovery: settlementTotal - totalAdsCost + totalRecoverySheet,
  };
}
