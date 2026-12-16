/**
 * Shared numeric input sanitizers for Android text fields.
 * Prevents multiple decimal points, leading garbage, or NaN values.
 */

export function sanitizeDecimalInput(raw: string): {
  text: string;
  value: number;
} {
  const stripped = raw.replace(/[^0-9.]/g, '');
  const parts = stripped.split('.');
  const normalized =
    parts.length > 1
      ? `${parts[0]}.${parts.slice(1).join('').slice(0, 2)}`
      : parts[0];

  const parsed = parseFloat(normalized);
  return {
    text: normalized,
    value: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
  };
}

export function sanitizeIntegerInput(
  raw: string,
  fallback = 1
): {
  text: string;
  value: number;
} {
  const stripped = raw.replace(/[^0-9]/g, '');
  const parsed = parseInt(stripped, 10);
  return {
    text: stripped,
    value: Number.isFinite(parsed) && parsed > 0 ? parsed : fallback,
  };
}

/**
 * Safely evaluates basic inline arithmetic expressions (e.g., "150+45", "1200*2")
 * without `eval`, returning a 2-decimal rounded non-negative number or `null`.
 */
export function evaluateAmountExpression(raw: string): number | null {
  const cleaned = raw.replace(/\s+/g, '');
  if (!cleaned || !/^[0-9.+*/-]+$/.test(cleaned)) return null;
  if (!/[+*/-]/.test(cleaned)) {
    const n = parseFloat(cleaned);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
  }

  const tokens = cleaned.match(/\d+(?:\.\d+)?|[+*/-]/g);
  if (!tokens || tokens.join('') !== cleaned) return null;

  const numbers: number[] = [];
  const ops: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (i % 2 === 0) {
      const n = parseFloat(t);
      if (!Number.isFinite(n)) return null;
      numbers.push(n);
    } else {
      if (!/^[+*/-]$/.test(t)) return null;
      ops.push(t);
    }
  }
  if (numbers.length !== ops.length + 1) return null;

  // Pass 1: * and /
  const addNums: number[] = [numbers[0]];
  const addOps: string[] = [];
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    const next = numbers[i + 1];
    if (op === '*' || op === '/') {
      const prev = addNums.pop()!;
      if (op === '/' && next === 0) return null;
      addNums.push(op === '*' ? prev * next : prev / next);
    } else {
      addOps.push(op);
      addNums.push(next);
    }
  }

  // Pass 2: + and -
  let total = addNums[0];
  for (let i = 0; i < addOps.length; i++) {
    total = addOps[i] === '+' ? total + addNums[i + 1] : total - addNums[i + 1];
  }
  if (!Number.isFinite(total) || total < 0) return null;
  return Math.round(total * 100) / 100;
}

export function sanitizeAmountExpressionInput(raw: string): {
  text: string;
  value: number;
} {
  const stripped = raw.replace(/[^0-9.+*/-]/g, '');
  const evaluated = evaluateAmountExpression(stripped);
  if (evaluated !== null) {
    return { text: stripped, value: evaluated };
  }
  const fallback = sanitizeDecimalInput(stripped);
  return { text: stripped, value: fallback.value };
}
