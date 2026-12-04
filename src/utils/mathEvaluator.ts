export type AngleUnit = 'DEG' | 'RAD';

type Token =
  | { type: 'number'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' };

function factorial(n: number): number {
  if (!Number.isFinite(n) || n < 0 || Math.floor(n) !== n) {
    throw new Error('Factorial requires a non-negative integer');
  }
  if (n > 170) {
    throw new Error('Value too large for factorial');
  }
  let res = 1;
  for (let i = 2; i <= n; i++) {
    res *= i;
  }
  return res;
}

function cleanFloatPrecision(n: number): number {
  if (!Number.isFinite(n)) {
    throw new Error('Result is undefined or out of range');
  }
  if (Math.abs(n) < 1e-13) return 0;
  return Number.parseFloat(n.toPrecision(13));
}

export function formatCalcNumber(n: number): string {
  if (!Number.isFinite(n)) return 'Error';
  const cleaned = cleanFloatPrecision(n);
  if (Object.is(cleaned, -0)) return '0';
  const abs = Math.abs(cleaned);
  if ((abs >= 1e12 || (abs > 0 && abs < 1e-7))) {
    return cleaned.toExponential(8).replace(/\.?0+e/, 'e');
  }
  return String(cleaned);
}

function tokenize(expr: string): Token[] {
  const normalized = expr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, 'pi')
    .replace(/√/g, 'sqrt')
    .trim();

  const raw: Token[] = [];
  let i = 0;

  while (i < normalized.length) {
    const ch = normalized[i];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dotCount = 0;
      while (i < normalized.length && /[0-9.]/.test(normalized[i])) {
        if (normalized[i] === '.') {
          dotCount++;
          if (dotCount > 1) throw new Error('Invalid decimal number');
        }
        numStr += normalized[i];
        i++;
      }
      // Scientific notation like 1.5e-4 or 2E+3
      if (
        i < normalized.length &&
        (normalized[i] === 'e' || normalized[i] === 'E') &&
        /[0-9+-]/.test(normalized[i + 1] ?? '')
      ) {
        const nextCh = normalized[i + 1];
        const afterNext = normalized[i + 2] ?? '';
        if (/[0-9]/.test(nextCh) || ((nextCh === '+' || nextCh === '-') && /[0-9]/.test(afterNext))) {
          numStr += normalized[i++];
          if (normalized[i] === '+' || normalized[i] === '-') {
            numStr += normalized[i++];
          }
          while (i < normalized.length && /[0-9]/.test(normalized[i])) {
            numStr += normalized[i++];
          }
        }
      }
      const parsed = Number(numStr);
      if (!Number.isFinite(parsed)) {
        throw new Error('Invalid number');
      }
      raw.push({ type: 'number', value: parsed });
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let ident = '';
      while (i < normalized.length && /[a-zA-Z0-9_]/.test(normalized[i])) {
        ident += normalized[i];
        i++;
      }
      raw.push({ type: 'ident', value: ident.toLowerCase() });
      continue;
    }

    if (ch === '(') {
      raw.push({ type: 'lparen' });
      i++;
      continue;
    }
    if (ch === ')') {
      raw.push({ type: 'rparen' });
      i++;
      continue;
    }

    if (['+', '-', '*', '/', '^', '!', '%'].includes(ch)) {
      raw.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    throw new Error(`Unsupported character "${ch}"`);
  }

  // Insert implicit multiplication where appropriate:
  // e.g., 2(3), (2)(3), 2pi, 2sin(30), pi(2), )2, )sin(
  const out: Token[] = [];
  for (let idx = 0; idx < raw.length; idx++) {
    const curr = raw[idx];
    const prev = out[out.length - 1];
    if (prev) {
      const prevEndsValue =
        prev.type === 'number' ||
        prev.type === 'rparen' ||
        (prev.type === 'ident' && (prev.value === 'pi' || prev.value === 'e' || prev.value === 'ans')) ||
        (prev.type === 'op' && (prev.value === '!' || prev.value === '%'));
      const currStartsValue =
        curr.type === 'number' || curr.type === 'lparen' || curr.type === 'ident';

      if (prevEndsValue && currStartsValue) {
        out.push({ type: 'op', value: '*' });
      }
    }
    out.push(curr);
  }

  return out;
}

export function evaluateMathExpression(
  expression: string,
  angleUnit: AngleUnit = 'DEG',
  ansValue = 0,
): number {
  const tokens = tokenize(expression);
  if (tokens.length === 0) {
    throw new Error('Empty expression');
  }

  let pos = 0;
  const peek = (): Token | undefined => tokens[pos];
  const consume = (): Token => tokens[pos++];

  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const fromRad = (rad: number) => (rad * 180) / Math.PI;

  const parseExpression = (): number => parseAddSub();

  const parseAddSub = (): number => {
    let left = parseMulDiv();
    while (peek()?.type === 'op' && ((peek() as { value: string }).value === '+' || (peek() as { value: string }).value === '-')) {
      const op = (consume() as { type: 'op'; value: string }).value;
      const right = parseMulDiv();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseMulDiv = (): number => {
    let left = parseUnary();
    while (
      peek()?.type === 'op' &&
      ['*', '/'].includes((peek() as { value: string }).value)
    ) {
      const op = (consume() as { type: 'op'; value: string }).value;
      const right = parseUnary();
      if (op === '/') {
        if (right === 0) throw new Error('Cannot divide by zero');
        left = left / right;
      } else {
        left = left * right;
      }
    }
    while (peek()?.type === 'ident' && (peek() as { value: string }).value === 'mod') {
      consume();
      const right = parseUnary();
      if (right === 0) throw new Error('Modulo by zero');
      left = left % right;
    }
    return left;
  };

  const parseUnary = (): number => {
    if (peek()?.type === 'op') {
      const val = (peek() as { value: string }).value;
      if (val === '+' || val === '-') {
        consume();
        const operand = parseUnary();
        return val === '-' ? -operand : operand;
      }
    }
    return parsePower();
  };

  const parsePower = (): number => {
    const base = parsePostfix();
    if (peek()?.type === 'op' && (peek() as { value: string }).value === '^') {
      consume();
      const exp = parseUnary();
      const res = Math.pow(base, exp);
      if (!Number.isFinite(res)) {
        throw new Error('Math domain error');
      }
      return res;
    }
    return base;
  };

  const parsePostfix = (): number => {
    let val = parsePrimary();
    while (
      peek()?.type === 'op' &&
      ((peek() as { value: string }).value === '!' || (peek() as { value: string }).value === '%')
    ) {
      const op = (consume() as { type: 'op'; value: string }).value;
      if (op === '!') {
        val = factorial(val);
      } else {
        val = val / 100;
      }
    }
    return val;
  };

  const applyFunction = (fn: string, arg: number): number => {
    switch (fn) {
      case 'sin': {
        const rad = angleUnit === 'DEG' ? toRad(arg) : arg;
        return cleanFloatPrecision(Math.sin(rad));
      }
      case 'cos': {
        const rad = angleUnit === 'DEG' ? toRad(arg) : arg;
        return cleanFloatPrecision(Math.cos(rad));
      }
      case 'tan': {
        const rad = angleUnit === 'DEG' ? toRad(arg) : arg;
        if (Math.abs(Math.cos(rad)) < 1e-14) {
          throw new Error('Undefined tangent (90° asymptote)');
        }
        return cleanFloatPrecision(Math.tan(rad));
      }
      case 'asin': {
        if (arg < -1 || arg > 1) throw new Error('Domain error for asin');
        const rad = Math.asin(arg);
        return angleUnit === 'DEG' ? fromRad(rad) : rad;
      }
      case 'acos': {
        if (arg < -1 || arg > 1) throw new Error('Domain error for acos');
        const rad = Math.acos(arg);
        return angleUnit === 'DEG' ? fromRad(rad) : rad;
      }
      case 'atan': {
        const rad = Math.atan(arg);
        return angleUnit === 'DEG' ? fromRad(rad) : rad;
      }
      case 'sinh':
        return Math.sinh(arg);
      case 'cosh':
        return Math.cosh(arg);
      case 'tanh':
        return Math.tanh(arg);
      case 'asinh':
        return Math.asinh(arg);
      case 'acosh':
        if (arg < 1) throw new Error('Domain error for acosh');
        return Math.acosh(arg);
      case 'atanh':
        if (arg <= -1 || arg >= 1) throw new Error('Domain error for atanh');
        return Math.atanh(arg);
      case 'sqrt':
        if (arg < 0) throw new Error('Square root of negative number');
        return Math.sqrt(arg);
      case 'cbrt':
        return Math.cbrt(arg);
      case 'ln':
        if (arg <= 0) throw new Error('Logarithm requires positive input');
        return Math.log(arg);
      case 'log':
      case 'log10':
        if (arg <= 0) throw new Error('Logarithm requires positive input');
        return Math.log10(arg);
      case 'log2':
        if (arg <= 0) throw new Error('Logarithm requires positive input');
        return Math.log2(arg);
      case 'exp':
        return Math.exp(arg);
      case 'abs':
        return Math.abs(arg);
      case 'fact':
        return factorial(arg);
      default:
        throw new Error(`Unknown function "${fn}"`);
    }
  };

  const parsePrimary = (): number => {
    const tok = peek();
    if (!tok) {
      throw new Error('Unexpected end of expression');
    }

    if (tok.type === 'number') {
      consume();
      return tok.value;
    }

    if (tok.type === 'ident') {
      consume();
      if (tok.value === 'pi') return Math.PI;
      if (tok.value === 'e') return Math.E;
      if (tok.value === 'ans') return ansValue;

      if (peek()?.type === 'lparen') {
        consume();
        const arg = parseExpression();
        if (peek()?.type !== 'rparen') {
          throw new Error('Missing closing parenthesis ")"');
        }
        consume();
        return applyFunction(tok.value, arg);
      }
      // Allow e.g. sin 30 or sqrt 16
      const arg = parseUnary();
      return applyFunction(tok.value, arg);
    }

    if (tok.type === 'lparen') {
      consume();
      const val = parseExpression();
      if (peek()?.type !== 'rparen') {
        throw new Error('Missing closing parenthesis ")"');
      }
      consume();
      return val;
    }

    throw new Error('Invalid expression syntax');
  };

  const result = parseExpression();
  if (pos < tokens.length) {
    throw new Error('Unexpected token in expression');
  }
  return cleanFloatPrecision(result);
}
