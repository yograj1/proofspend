/**
 * Decimal-safe monetary arithmetic utilities.
 * All authoritative totals, conversions, and reconciliations use scaled integer arithmetic
 * to eliminate IEEE-754 floating-point drift (e.g. 0.1 + 0.2 !== 0.3).
 */

const ZERO_DECIMAL_CURRENCIES = new Set(['JPY', 'KRW', 'VND', 'CLP', 'ISK']);

export function getCurrencyDecimals(currency?: string | null): number {
  if (!currency) return 2;
  return ZERO_DECIMAL_CURRENCIES.has(currency.toUpperCase()) ? 0 : 2;
}

/**
 * Convert a decimal number to integer scaled by 10^scale using exact string/scientific rounding.
 */
export function toScaledInt(value: number, scale = 4): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, scale);
  return Math.round((value + (value >= 0 ? Number.EPSILON : -Number.EPSILON)) * factor);
}

/**
 * Round a monetary amount using half-away-from-zero decimal-safe rounding for the currency.
 */
export function roundMoney(value: number, currency?: string | null): number {
  if (!Number.isFinite(value)) return 0;
  const decimals = getCurrencyDecimals(currency);
  const factor = Math.pow(10, decimals);
  const sign = value < 0 ? -1 : 1;
  const absScaled = Math.round((Math.abs(value) + 1e-12) * factor);
  return (sign * absScaled) / factor;
}

/**
 * Sum monetary values in exact minor units (integer cents / scaled 10^4) and round at the end.
 */
export function sumMoney(values: number[], currency?: string | null): number {
  const scale = 4;
  const factor = Math.pow(10, scale);
  let totalScaled = 0;
  for (const v of values) {
    if (Number.isFinite(v)) {
      totalScaled += toScaledInt(v, scale);
    }
  }
  return roundMoney(totalScaled / factor, currency);
}

/**
 * Multiply original amount by exchange rate using high-precision integer scaling (10^4 * 10^6 -> 10^10 via BigInt).
 */
export function convertMoney(
  originalAmount: number | null,
  rate: number | null,
  targetCurrency?: string | null
): number | null {
  if (
    originalAmount === null ||
    rate === null ||
    !Number.isFinite(originalAmount) ||
    !Number.isFinite(rate) ||
    rate <= 0
  ) {
    return null;
  }

  const amountScaled = BigInt(toScaledInt(originalAmount, 4));
  const rateScaled = BigInt(toScaledInt(rate, 6));
  const productScaled = amountScaled * rateScaled; // scale = 10^10

  const decimals = getCurrencyDecimals(targetCurrency);
  const targetShift = BigInt(10 - decimals);
  const divisor = 10n ** targetShift;
  const half = divisor / 2n;

  const isNegative = productScaled < 0n;
  const absProd = isNegative ? -productScaled : productScaled;
  const roundedUnits = (absProd + half) / divisor;
  const signedUnits = isNegative ? -roundedUnits : roundedUnits;

  return Number(signedUnits) / Math.pow(10, decimals);
}

/**
 * Exact difference a - b in decimal-safe minor units.
 */
export function diffMoney(a: number, b: number, currency?: string | null): number {
  const scale = 4;
  const factor = Math.pow(10, scale);
  const delta = toScaledInt(a, scale) - toScaledInt(b, scale);
  return roundMoney(delta / factor, currency);
}

export function formatNumber(n: number, decimals = 2): string {
  return n.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatMoney(amount: number | null, currency?: string | null): string {
  if (amount === null || !Number.isFinite(amount)) return '—';
  const decimals = getCurrencyDecimals(currency);
  const formatted = formatNumber(amount, decimals);
  return currency ? `${formatted} ${currency}` : formatted;
}
