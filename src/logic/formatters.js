import { parseAmount } from './numbers.js';

/**
 * Formatting utilities for the Meesho Profit Calculator.
 */

/**
 * Format a number as Indian Rupees (₹) with lakh/crore grouping.
 * e.g. 123456.78 → "₹1,23,456.78"
 */
export function formatINR(amount) {
  const num = parseAmount(amount);
  if (num === null) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

/**
 * Format a date string or Date object into "21 Nov 2026".
 */
export function formatDate(dateInput) {
  if (!dateInput) return '—';
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) return String(dateInput);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Format a decimal as a percentage string.
 * e.g. 12.345 → "12.3%"
 */
export function formatPercent(value, decimals = 1) {
  const num = parseAmount(value);
  if (num === null) return '0.0%';
  return `${num.toFixed(decimals)}%`;
}

/**
 * Format a large number with K/L/Cr suffixes for compact display.
 * e.g. 150000 → "1.5L", 10000000 → "1Cr"
 */
export function formatCompact(amount) {
  const num = parseAmount(amount);
  if (num === null) return '0';
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 10_000_000) return `${sign}${(abs / 10_000_000).toFixed(2)}Cr`;
  if (abs >= 100_000)   return `${sign}${(abs / 100_000).toFixed(2)}L`;
  if (abs >= 1_000)     return `${sign}${(abs / 1_000).toFixed(1)}K`;
  return `${sign}${abs.toFixed(0)}`;
}
