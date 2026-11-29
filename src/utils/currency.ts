import type { SupportedCurrency } from '../types';

export const CURRENCY_META: Record<
  SupportedCurrency,
  { symbol: string; label: string; southAsian: boolean }
> = {
  USD: { symbol: '$', label: 'USD ($)', southAsian: false },
  EUR: { symbol: '€', label: 'EUR (€)', southAsian: false },
  GBP: { symbol: '£', label: 'GBP (£)', southAsian: false },
  INR: { symbol: '₹', label: 'INR (₹)', southAsian: true },
  NPR: { symbol: 'NPR', label: 'NPR (रू)', southAsian: true },
  AUD: { symbol: 'A$', label: 'AUD (A$)', southAsian: false },
  CAD: { symbol: 'C$', label: 'CAD (C$)', southAsian: false },
  JPY: { symbol: '¥', label: 'JPY (¥)', southAsian: false },
};

export const SUPPORTED_CURRENCIES: SupportedCurrency[] = [
  'USD',
  'EUR',
  'GBP',
  'INR',
  'NPR',
  'AUD',
  'CAD',
  'JPY',
];

/**
 * Multi-currency formatter supporting both South Asian (Lakh/Crore) and
 * international (K/M/B) digit grouping, Private Mode masking, and split parts.
 */
export function getCurrencySymbol(
  currency: SupportedCurrency = 'NPR'
): string {
  if (currency === 'NPR') return 'NPR ';
  return CURRENCY_META[currency]?.symbol ?? '$';
}

function formatCompactValue(
  absVal: number,
  southAsian: boolean
): string | null {
  if (southAsian) {
    if (absVal >= 10_000_000) return `${(absVal / 10_000_000).toFixed(2)} Cr`;
    if (absVal >= 100_000) return `${(absVal / 100_000).toFixed(2)} L`;
    return null;
  }
  if (absVal >= 1_000_000_000) return `${(absVal / 1_000_000_000).toFixed(2)}B`;
  if (absVal >= 1_000_000) return `${(absVal / 1_000_000).toFixed(2)}M`;
  if (absVal >= 100_000) return `${(absVal / 1_000).toFixed(1)}K`;
  return null;
}

function formatIntegerGrouping(intPart: string, southAsian: boolean): string {
  if (southAsian) {
    if (intPart.length > 3) {
      const lastThree = intPart.slice(-3);
      const otherNumbers = intPart.slice(0, -3);
      return (
        otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + lastThree
      );
    }
    return intPart;
  }
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function formatCurrencyParts(
  amount: number,
  currency: SupportedCurrency = 'NPR',
  compact = false,
  privateMode = false
): {
  sign: string;
  symbol: string;
  integerPart: string;
  decimalPart: string;
} {
  const meta = CURRENCY_META[currency] ?? CURRENCY_META.NPR;
  const symbol = meta.symbol;
  if (privateMode) {
    return {
      sign: '',
      symbol,
      integerPart: '••••',
      decimalPart: '',
    };
  }

  const isNegative = amount < 0;
  const absVal = Math.abs(Number(amount) || 0);
  const sign = isNegative ? '−' : '';

  if (compact) {
    const compacted = formatCompactValue(absVal, meta.southAsian);
    if (compacted) {
      return {
        sign,
        symbol,
        integerPart: compacted,
        decimalPart: '',
      };
    }
  }

  const hasDecimals = currency !== 'JPY' && absVal % 1 !== 0;
  const fixed = hasDecimals ? absVal.toFixed(2) : Math.round(absVal).toString();
  const [intPart, decPart] = fixed.split('.');

  return {
    sign,
    symbol,
    integerPart: formatIntegerGrouping(intPart, meta.southAsian),
    decimalPart: decPart ? `.${decPart}` : '',
  };
}

export function formatCurrency(
  amount: number,
  currency: SupportedCurrency = 'NPR',
  compact = false,
  privateMode = false
): string {
  const meta = CURRENCY_META[currency] ?? CURRENCY_META.NPR;
  const sym = getCurrencySymbol(currency);
  if (privateMode) {
    return `${sym}••••`;
  }

  const isNegative = amount < 0;
  const absVal = Math.abs(Number(amount) || 0);

  if (compact) {
    const compacted = formatCompactValue(absVal, meta.southAsian);
    if (compacted) {
      return `${isNegative ? '-' : ''}${sym}${compacted}`;
    }
  }

  const hasDecimals = currency !== 'JPY' && absVal % 1 !== 0;
  const fixed = hasDecimals ? absVal.toFixed(2) : Math.round(absVal).toString();
  const [intPart, decPart] = fixed.split('.');

  const formattedInt = formatIntegerGrouping(intPart, meta.southAsian);
  const finalNumber = decPart ? `${formattedInt}.${decPart}` : formattedInt;
  return `${isNegative ? '- ' : ''}${sym}${finalNumber}`;
}

export function getFinanceHealthMeta(score: number): {
  color: string;
  label: string;
  description: string;
} {
  if (score >= 80) {
    return {
      color: '#37A13B',
      label: 'EXCELLENT',
      description:
        'Strong savings rate, healthy positive cash flow, and consistent habit & bill completion.',
    };
  }
  if (score >= 60) {
    return {
      color: '#2563EB',
      label: 'GOOD',
      description:
        'Your cash flow and daily records are well balanced. Keep building your net savings buffer.',
    };
  }
  if (score >= 40) {
    return {
      color: '#D97706',
      label: 'FAIR',
      description:
        'Expenses are consuming a large share of income or some reminders need attention.',
    };
  }
  return {
    color: '#EF4444',
    label: 'NEEDS ATTENTION',
    description:
      'Expenses currently exceed income or overdue reminders require immediate review.',
  };
}
