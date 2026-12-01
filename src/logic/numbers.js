/**
 * Parse numeric values from reports, including currency symbols and
 * comma-grouped amounts. Returns null when the value is not numeric.
 */
export function parseAmount(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  let text = String(value ?? '').trim();
  if (!text) return null;

  text = text
    .replace(/₹|INR|Rs\.?/gi, '')
    .replace(/[\s,]/g, '');

  const isParenthesized = /^\(.*\)$/.test(text);
  if (isParenthesized) text = text.slice(1, -1);

  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;

  const amount = Number(text);
  if (!Number.isFinite(amount)) return null;
  return isParenthesized ? -Math.abs(amount) : amount;
}
