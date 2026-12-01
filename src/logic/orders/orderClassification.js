/**
 * All canonical order status values used throughout the app.
 * Keep ALL statuses even if absent in a given month's data —
 * other months may contain them.
 */
export const ORDER_STATUSES = {
  DELIVERED: 'DELIVERED',
  RTO_COMPLETE: 'RTO_COMPLETE',
  RTO_LOCKED: 'RTO_LOCKED',
  CANCELLED: 'CANCELLED',
  EXCHANGE: 'EXCHANGE',
  LOST: 'LOST',       // confirmed in Sept 2026 data (3 occurrences)
  RETURN: 'RETURN',   // set by payment cross-check (not in order CSV)
  OTHER: 'OTHER',
};

/**
 * Map raw `Reason for Credit Entry` values to canonical status.
 * Matching is case-insensitive and trims whitespace.
 */
const STATUS_MAP = {
  'delivered': ORDER_STATUSES.DELIVERED,
  'rto_complete': ORDER_STATUSES.RTO_COMPLETE,
  'rto complete': ORDER_STATUSES.RTO_COMPLETE,
  'rto_locked': ORDER_STATUSES.RTO_LOCKED,
  'rto locked': ORDER_STATUSES.RTO_LOCKED,
  'cancelled': ORDER_STATUSES.CANCELLED,
  'canceled': ORDER_STATUSES.CANCELLED,
  'exchange': ORDER_STATUSES.EXCHANGE,
  'lost': ORDER_STATUSES.LOST,
  'return': ORDER_STATUSES.RETURN,
};

/**
 * Classify a single order row based on `Reason for Credit Entry`.
 * Returns the canonical ORDER_STATUSES value.
 */
export function classifyOrder(row) {
  const raw = String(row['Reason for Credit Entry'] ?? '').trim().toLowerCase();
  return STATUS_MAP[raw] ?? ORDER_STATUSES.OTHER;
}

/**
 * Map payment sheet `Live Order Status` to canonical order status.
 * Used for the cross-check override.
 */
const PAYMENT_STATUS_MAP = {
  'delivered': ORDER_STATUSES.DELIVERED,
  'rto': ORDER_STATUSES.RTO_COMPLETE,
  'return': ORDER_STATUSES.RETURN,
  'exchange': ORDER_STATUSES.EXCHANGE,
  'cancelled': ORDER_STATUSES.CANCELLED,
  'canceled': ORDER_STATUSES.CANCELLED,
};

export function classifyPaymentStatus(paymentRow) {
  const liveRaw = String(paymentRow?.['Live Order Status'] ?? '').trim().toLowerCase();
  return PAYMENT_STATUS_MAP[liveRaw];
}

/**
 * Cross-check and potentially override an order's status using the
 * payment row's `Live Order Status`.
 *
 * Exchange always wins. Return overrides only a DELIVERED order; other statuses
 * remain as supplied by the order CSV.
 *
 * @param {string} orderStatus - canonical status from classifyOrder()
 * @param {object} paymentRow - matched payment row (may be null/undefined)
 * @returns {string} final canonical status
 */
export function reclassifyFromPayment(orderStatus, paymentRow) {
  if (!paymentRow) return orderStatus;
  const liveStatus = classifyPaymentStatus(paymentRow);
  if (liveStatus === ORDER_STATUSES.EXCHANGE) return ORDER_STATUSES.EXCHANGE;
  if (orderStatus === ORDER_STATUSES.DELIVERED && liveStatus === ORDER_STATUSES.RETURN) return ORDER_STATUSES.RETURN;
  return orderStatus;
}

/**
 * Classify all rows in the orders array.
 * Returns enriched rows with a `_status` field added.
 */
export function classifyOrders(rows) {
  return rows.map((row) => ({
    ...row,
    _status: classifyOrder(row),
  }));
}
