/**
 * 无 eval / 无 Function 的安全数学表达式求值器
 * 仅支持数字、变量 x、常量 pi/e、四则运算、乘方 ^、括号及白名单数学函数。
 */

const MATH_FUNCS = {
  sin: Math.sin,
  cos: Math.cos,
  tan: (v) => (Math.abs(Math.cos(v)) > 0.08 ? Math.tan(v) : NaN),
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sqrt: (v) => (v >= 0 ? Math.sqrt(v) : NaN),
  abs: Math.abs,
  ln: (v) => (v > 0.05 ? Math.log(v) : NaN),
  log: (v) => (v > 0.05 ? Math.log(v) : NaN),
  exp: Math.exp,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round
};

export function createSafeMathEvaluator(rawExpr) {
  const raw = String(rawExpr || 'x^2')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/^y=/, '')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/\*\*/g, '^')
    .replace(/(\d)(x|\()/g, '$1*$2')
    .replace(/(x|\))(\d|\()/g, '$1*$2');

  const tokens = [];
  let i = 0;
  let valid = raw.length > 0 && raw.length <= 120;

  while (valid && i < raw.length) {
    const ch = raw[i];
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let num = '';
      while (i < raw.length && ((raw[i] >= '0' && raw[i] <= '9') || raw[i] === '.')) {
        num += raw[i++];
      }
      const parsed = Number(num);
      if (!Number.isFinite(parsed)) {
        valid = false;
        break;
      }
      tokens.push({ type: 'num', value: parsed });
    } else if (ch >= 'a' && ch <= 'z') {
      let ident = '';
      while (i < raw.length && raw[i] >= 'a' && raw[i] <= 'z') {
        ident += raw[i++];
      }
      tokens.push({ type: 'ident', value: ident });
    } else if ('+-*/^()'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
    } else {
      valid = false;
      break;
    }
  }

  if (!valid || tokens.length === 0) {
    return (x) => Math.pow(x, 2);
  }

  return (xVal) => {
    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const parseExpr = () => {
      let left = parseTerm();
      while (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    };

    const parseTerm = () => {
      let left = parsePower();
      while (peek()?.type === 'op' && (peek().value === '*' || peek().value === '/')) {
        const op = consume().value;
        const right = parsePower();
        left = op === '/' ? (Math.abs(right) > 0.05 ? left / right : NaN) : left * right;
      }
      return left;
    };

    const parsePower = () => {
      const base = parseUnary();
      if (peek()?.type === 'op' && peek().value === '^') {
        consume();
        return Math.pow(base, parsePower());
      }
      return base;
    };

    const parseUnary = () => {
      if (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const val = parseUnary();
        return op === '-' ? -val : val;
      }
      return parsePrimary();
    };

    const parsePrimary = () => {
      const tok = peek();
      if (!tok) return NaN;
      if (tok.type === 'num') {
        consume();
        return tok.value;
      }
      if (tok.type === 'ident') {
        consume();
        if (tok.value === 'x') return xVal;
        if (tok.value === 'pi') return Math.PI;
        if (tok.value === 'e') return Math.E;
        const fn = MATH_FUNCS[tok.value];
        if (fn && peek()?.type === 'op' && peek().value === '(') {
          consume();
          const arg = parseExpr();
          if (peek()?.type === 'op' && peek().value === ')') consume();
          return fn(arg);
        }
        return NaN;
      }
      if (tok.type === 'op' && tok.value === '(') {
        consume();
        const val = parseExpr();
        if (peek()?.type === 'op' && peek().value === ')') consume();
        return val;
      }
      return NaN;
    };

    try {
      const res = parseExpr();
      return typeof res === 'number' && !Number.isNaN(res) ? res : NaN;
    } catch {
      return NaN;
    }
  };
}
