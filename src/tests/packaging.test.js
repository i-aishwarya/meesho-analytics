import { describe, it, expect } from 'vitest';
import { calcPackagingCost } from '../logic/costs/packaging.js';

describe('calcPackagingCost', () => {
  describe('per-parcel mode', () => {
    it('multiplies value by paid dispatched order count', () => {
      expect(calcPackagingCost({ mode: 'per-parcel', value: 15 }, 10)).toBe(150);
    });

    it('returns 0 when dispatched order count is 0', () => {
      expect(calcPackagingCost({ mode: 'per-parcel', value: 15 }, 0)).toBe(0);
    });

    it('handles decimal per-parcel cost', () => {
      expect(calcPackagingCost({ mode: 'per-parcel', value: 7.5 }, 100)).toBe(750);
    });
  });

  describe('monthly mode', () => {
    it('returns the flat monthly value regardless of count', () => {
      expect(calcPackagingCost({ mode: 'monthly', value: 5000 }, 2271)).toBe(5000);
    });

    it('returns flat value even with 0 orders', () => {
      expect(calcPackagingCost({ mode: 'monthly', value: 5000 }, 0)).toBe(5000);
    });
  });

  describe('edge cases', () => {
    it('returns 0 for null config', () => {
      expect(calcPackagingCost(null, 100)).toBe(0);
    });

    it('returns 0 when value is undefined', () => {
      expect(calcPackagingCost({ mode: 'per-parcel' }, 100)).toBe(0);
    });

    it('handles string value input', () => {
      expect(calcPackagingCost({ mode: 'per-parcel', value: '15' }, 10)).toBe(150);
    });

    it('parses comma-grouped currency input', () => {
      expect(calcPackagingCost({ mode: 'per-parcel', value: '₹1,250' }, 2)).toBe(2500);
    });
  });
});
