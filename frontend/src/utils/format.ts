/**
 * Pure formatting helpers shared by the POS screens.
 *
 * Everything here is side-effect free so it can be unit tested without a DOM or a backend.
 */

const CURRENCY_FORMATTER = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/**
 * Formats an amount as Indonesian Rupiah, e.g. `1500000` -> `"Rp 1.500.000"`.
 * `null` / `undefined` (and non-finite numbers) render as `"Rp 0"` so tables never show `NaN`.
 *
 * The ICU output uses a non-breaking space between the symbol and the digits; it is normalised to
 * a regular space so snapshots and string comparisons across browsers stay stable.
 */
export const formatRupiah = (value?: number | null): string => {
  const amount = value === null || value === undefined || !Number.isFinite(value) ? 0 : value;
  return CURRENCY_FORMATTER.format(amount).replace(/\u00A0/g, ' ');
};

/**
 * Rounds a monetary amount to WHOLE rupiah ("round half away from zero"), matching the backend's
 * `money.Round` policy: 1000.5 -> 1001, -5.5 -> -6, 3666.63 -> 3667.
 *
 * Indonesian salon transactions never use cents, and whole numbers are exactly representable in
 * JavaScript (`Number`), so the cart preview and the server total can never drift by a fraction.
 */
export const roundMoney = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  // Math.round is half-up for positives; mirror it for negatives so the behaviour is symmetric.
  return value < 0 ? -Math.round(Math.abs(value)) : Math.round(value);
};

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/;

/**
 * Extracts the `YYYY-MM-DD` key from an ISO timestamp or a plain date string.
 *
 * The leading date part is taken verbatim when present, so `2026-11-22T00:00:00Z` stays
 * `2026-11-22` regardless of the machine timezone. Other parseable values fall back to the
 * local calendar date; unparseable input yields an empty string.
 */
export const parseDateKey = (value?: string): string => {
  if (!value) return '';

  const trimmed = value.trim();
  const match = DATE_KEY_PATTERN.exec(trimmed);
  if (match) return `${match[1]}-${match[2]}-${match[3]}`;

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return '';

  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const day = String(parsed.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};
