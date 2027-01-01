export type Operator = '+' | '−' | '×' | '÷';
export type CalcKey = Operator | '=' | 'C' | '⌫' | '%' | '.' | `${number}`;

/** Numbers and operators in turn, starting with a number. */
export type Calc = {
  tokens: string[];
  /** The last number is an answer, so typing a digit starts again. */
  fixed: boolean;
};

export const EMPTY_CALC: Calc = { tokens: ['0'], fixed: false };
const MAX_DIGITS = 10;
const MAX_TOKENS = 41;

const isOperator = (token: string): token is Operator => '+−×÷'.includes(token);
/** Plain text for a number, without the tail of digits that floating point adds. */
const clean = (value: number) => {
  const text = value.toFixed(6);
  return text.includes('e') ? text : String(Number(text));
};

/** Works out × and ÷ before + and −. Null when dividing by zero. */
export function calculate(tokens: string[]): number | null {
  const used = isOperator(tokens[tokens.length - 1]) ? tokens.slice(0, -1) : tokens;
  let sum = 0;
  let term = Number(used[0]);
  for (let i = 1; i < used.length; i += 2) {
    const value = Number(used[i + 1]);
    if (used[i] === '×') term *= value;
    else if (used[i] === '÷') term /= value;
    else {
      sum += term;
      term = used[i] === '+' ? value : -value;
    }
  }
  const total = sum + term;
  return Number.isFinite(total) ? total : null;
}

/** Puts a number in, such as the basket total: after an operator, or in place of the last number. */
export function insertNumber({ tokens }: Calc, value: number): Calc {
  const before = isOperator(tokens[tokens.length - 1]) ? tokens : tokens.slice(0, -1);
  return { tokens: [...before, clean(value)], fixed: true };
}

export function press(calc: Calc, key: CalcKey): Calc {
  const { tokens, fixed } = calc;
  const last = tokens[tokens.length - 1];
  const before = tokens.slice(0, -1);

  if (key === 'C') return EMPTY_CALC;
  if (key === '⌫') {
    if (fixed || isOperator(last) || /^-?.$/.test(last)) {
      return before.length ? { tokens: before, fixed: false } : EMPTY_CALC;
    }
    return { tokens: [...before, last.slice(0, -1)], fixed: false };
  }
  if (key === '=') {
    const answer = calculate(tokens);
    return answer === null ? calc : { tokens: [clean(answer)], fixed: true };
  }
  if (key === '%') {
    if (isOperator(last)) return calc;
    // "100 − 20%" takes off 20% of the 100. After × or ÷ it is just 0.2.
    const operator = before[before.length - 1];
    const base = operator === '+' || operator === '−' ? calculate(before) : 1;
    if (base === null) return calc;
    return { tokens: [...before, clean((base * Number(last)) / 100)], fixed: true };
  }
  if (isOperator(key)) {
    if (isOperator(last)) return { tokens: [...before, key], fixed: false };
    return tokens.length >= MAX_TOKENS ? calc : { tokens: [...tokens, key], fixed: false };
  }

  const digit = key === '.' ? '0.' : key;
  if (isOperator(last)) return { tokens: [...tokens, digit], fixed: false };
  if (fixed) return { tokens: [...before, digit], fixed: false };
  if (key === '.') {
    return last.includes('.') ? calc : { tokens: [...before, `${last}.`], fixed: false };
  }
  if (last === '0') return { tokens: [...before, key], fixed: false };
  if (last.replace('.', '').length >= MAX_DIGITS) return calc;
  return { tokens: [...before, last + key], fixed: false };
}

/** The answer so far, as it is shown. */
export function answerText({ tokens }: Calc) {
  const answer = calculate(tokens);
  return answer === null ? "Can't divide by 0" : clean(answer).replace('-', '−');
}
