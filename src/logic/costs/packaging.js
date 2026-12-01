import { parseAmount } from '../numbers.js';

/**
 * Calculate total packaging cost.
 *
 * Modes:
 *   'per-parcel' — cost per paid dispatched parcel × number of eligible orders
 *   'monthly'    — a flat monthly cost regardless of order count
 *
 * @param {{ mode: 'per-parcel'|'monthly', value: number }} config
 * @param {number} dispatchedCount - number of paid dispatched orders
 * @returns {number} total packaging cost
 */
export function calcPackagingCost(config, deliveredCount) {
  if (!config || config.value === undefined || config.value === null) return 0;
  const value = parseAmount(config.value) ?? 0;
  if (config.mode === 'per-parcel') {
    return value * (deliveredCount || 0);
  }
  if (config.mode === 'monthly') {
    return value;
  }
  return 0;
}
