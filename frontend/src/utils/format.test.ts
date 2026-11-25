import { describe, expect, it } from 'vitest';
import { formatRupiah, parseDateKey, roundMoney } from './format';

describe('formatRupiah', () => {
  it('formats whole rupiah amounts with Indonesian thousand separators', () => {
    expect(formatRupiah(1500000)).toBe('Rp 1.500.000');
    expect(formatRupiah(12500)).toBe('Rp 12.500');
    expect(formatRupiah(0)).toBe('Rp 0');
  });

  it('treats null, undefined and non-finite values as zero', () => {
    expect(formatRupiah(null)).toBe('Rp 0');
    expect(formatRupiah(undefined)).toBe('Rp 0');
    expect(formatRupiah(Number.NaN)).toBe('Rp 0');
  });

  it('never emits fractional digits for IDR', () => {
    expect(formatRupiah(1999.99)).toBe('Rp 2.000');
  });

  it('keeps the sign for negative amounts', () => {
    expect(formatRupiah(-4500)).toBe('-Rp 4.500');
  });
});

describe('roundMoney', () => {
  it('rounds to two decimals', () => {
    expect(roundMoney(1234.5678)).toBe(1235);
    expect(roundMoney(2.345)).toBe(2);
    expect(roundMoney(1999.999)).toBe(2000);
  });

  it('rounds half away from zero, matching the backend', () => {
    expect(roundMoney(1000.5)).toBe(1001);
    expect(roundMoney(-1.5)).toBe(-2);
  });

  it('removes binary floating point noise', () => {
    expect(roundMoney(0.1 + 0.2)).toBe(0);
    expect(roundMoney(0.1 + 0.7)).toBe(1);
  });

  it('returns 0 for non-finite input', () => {
    expect(roundMoney(Number.POSITIVE_INFINITY)).toBe(0);
    expect(roundMoney(Number.NaN)).toBe(0);
  });
});

describe('parseDateKey', () => {
  it('extracts the date part from an ISO timestamp', () => {
    expect(parseDateKey('2026-11-22T00:00:00Z')).toBe('2026-11-22');
    expect(parseDateKey('2026-11-22T23:30:15.000Z')).toBe('2026-11-22');
  });

  it('returns plain date strings unchanged', () => {
    expect(parseDateKey('2026-11-22')).toBe('2026-11-22');
  });

  it('falls back to the local calendar date for other formats', () => {
    expect(parseDateKey('November 22, 2026')).toBe('2026-11-22');
  });

  it('returns an empty string for empty or invalid input', () => {
    expect(parseDateKey()).toBe('');
    expect(parseDateKey('')).toBe('');
    expect(parseDateKey('not-a-date')).toBe('');
  });
});
