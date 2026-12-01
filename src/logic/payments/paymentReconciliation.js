import { classifyPaymentStatus, reclassifyFromPayment } from '../orders/orderClassification.js';

/**
 * Reconcile orders against payment rows.
 *
 * Logic:
 * 1. Build a lookup map: Sub Order No → payment row
 * 2. For each order, match its aggregate payment and derive its final status.
 *    Unpaid cancelled orders are not pending; the P&L classifies them separately.
 * 3. Payment rows that matched no order → unmatchedPayments (belong to other months)
 *
 * @param {object[]} orders - classified order rows with _status
 * @param {object[]} payments - merged payment rows
 * @returns {{
 *   joinedOrders: object[],       // all orders, enriched with payment data + _finalStatus
 *   unmatchedPayments: object[]   // payment rows with no matching order
 * }}
 */
export function reconcileOrders(orders, payments) {
  // Build payment lookup by Sub Order No
  const paymentByOrderId = new Map();
  for (const p of payments) {
    const key = String(p['Sub Order No'] ?? '').trim();
    if (key) paymentByOrderId.set(key, p);
  }

  const matchedPaymentKeys = new Set();

  const joinedOrders = orders.map((order) => {
    const key = String(order['Sub Order No'] ?? '').trim();
    const paymentRow = paymentByOrderId.get(key) ?? null;

    if (paymentRow) matchedPaymentKeys.add(key);

    const finalStatus = reclassifyFromPayment(order._status, paymentRow);
    const paymentStatus = paymentRow ? classifyPaymentStatus(paymentRow) : undefined;
    const statusConflict = Boolean(paymentStatus && paymentStatus !== order._status);

    return {
      ...order,
      _payment: paymentRow,
      _finalStatus: finalStatus,
      _hasPayment: paymentRow !== null,
      _paymentStatus: paymentStatus ?? null,
      _statusConflict: statusConflict,
      _statusConflictDetails: statusConflict
        ? `${order._status} in order report / ${paymentStatus} in payment report`
        : '',
    };
  });

  // Payments that matched no order in this month → other months' orders
  const unmatchedPayments = payments.filter((p) => {
    const key = String(p['Sub Order No'] ?? '').trim();
    return key && !matchedPaymentKeys.has(key);
  });

  return { joinedOrders, unmatchedPayments };
}

/**
 * Convenience: group joined orders by their _finalStatus.
 * Returns an object { [status]: order[] }.
 */
export function groupByFinalStatus(joinedOrders) {
  const groups = {};
  for (const order of joinedOrders) {
    const s = order._finalStatus;
    if (!groups[s]) groups[s] = [];
    groups[s].push(order);
  }
  return groups;
}
