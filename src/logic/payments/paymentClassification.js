/**
 * Classify individual payment rows into canonical payment types.
 */

export const PAYMENT_TYPES = {
  SETTLEMENT: 'SETTLEMENT',
  REFUND: 'REFUND',
  ADS: 'ADS',
  DEDUCTION: 'DEDUCTION',
  OTHER: 'OTHER',
};

const PAYMENT_TYPE_MAP = {
  'settlement': PAYMENT_TYPES.SETTLEMENT,
  'order settlement': PAYMENT_TYPES.SETTLEMENT,
  'refund': PAYMENT_TYPES.REFUND,
  'return refund': PAYMENT_TYPES.REFUND,
  'ads': PAYMENT_TYPES.ADS,
  'advertisement': PAYMENT_TYPES.ADS,
  'deduction': PAYMENT_TYPES.DEDUCTION,
  'penalty': PAYMENT_TYPES.DEDUCTION,
  'fee': PAYMENT_TYPES.DEDUCTION,
};

/**
 * Classify a payment row.
 * Looks at `Payment Type` or `Transaction Type` columns.
 */
export function classifyPayment(row) {
  const raw = String(
    row['Payment Type'] ?? row['Transaction Type'] ?? ''
  ).trim().toLowerCase();
  return PAYMENT_TYPE_MAP[raw] ?? PAYMENT_TYPES.OTHER;
}

/**
 * Annotate all payment rows with _paymentType.
 */
export function classifyPayments(rows) {
  return rows.map((row) => ({
    ...row,
    _paymentType: classifyPayment(row),
  }));
}
