import { OHLCVCandle, Timeframe } from '../types/tradeforge';

export interface ChartinkPromptItem {
  id: string;
  name: string;
  category: 'Bollinger' | 'VWAP' | 'Supertrend' | 'Momentum' | 'MA Crossover' | 'Custom';
  direction: 'bullish' | 'bearish' | 'neutral';
  prompt: string;
  altPrompt?: string;
  altTimeframe?: Timeframe;
  defaultTimeframe: Timeframe;
  description: string;
  isCustom?: boolean;
}

export const DEFAULT_CHARTINK_PROMPTS: ChartinkPromptItem[] = [
  {
    id: 'bb-squeeze-breakout-bullish',
    name: 'Bollinger Band Squeeze Breakout BULLISH',
    category: 'Bollinger',
    direction: 'bullish',
    prompt: 'close > bollinger upper band(20,2)',
    defaultTimeframe: '1D',
    description: 'Price closes above the 20-period, 2σ upper Bollinger Band signaling upside breakout momentum.',
  },
  {
    id: 'bb-squeeze-breakout-bearish',
    name: 'Bollinger Band Squeeze Breakout BEARISH',
    category: 'Bollinger',
    direction: 'bearish',
    prompt: 'close < bollinger lower band(20,2)',
    defaultTimeframe: '1D',
    description: 'Price closes below the 20-period, 2σ lower Bollinger Band signaling downside breakdown.',
  },
  {
    id: 'bb-contra',
    name: 'Bollinger Band Contra',
    category: 'Bollinger',
    direction: 'bullish',
    prompt: 'close > sma(200) and low <= bollinger lower band(20,2)',
    defaultTimeframe: '1D',
    description: 'Mean-reversion pullback setup: stock in long-term uptrend (above 200 SMA) tagging lower Bollinger Band.',
  },
  {
    id: 'price-retrace-vwap',
    name: 'Price retrace near VWAP',
    category: 'VWAP',
    direction: 'neutral',
    prompt: 'abs(close - vwap) / vwap * 100 <= 0.05',
    altPrompt: 'abs(close - vwap) / vwap * 100 <= 0.5',
    altTimeframe: '5m',
    defaultTimeframe: '5m',
    description: 'Price tightly retracing to institutional VWAP within 0.05% (or 0.5% alt band) for intraday bounce/rejection.',
  },
  {
    id: 'supertrend-bullish-20ema',
    name: 'SUPERTREND(Bullish) + 20 EMA',
    category: 'Supertrend',
    direction: 'bullish',
    prompt: 'supertrend(10,3) = bullish and abs(close - ema(20)) / ema(20) * 100 <= 0.5',
    altPrompt: '5 minute supertrend(10,3) = bullish and abs(5 minute close - 5 minute ema(20)) / 5 minute ema(20) * 100 <= 0.5',
    altTimeframe: '5m',
    defaultTimeframe: '1D',
    description: 'Bullish Supertrend(10,3) trend alignment with price pulling back within 0.5% of the 20 EMA.',
  },
  {
    id: 'supertrend-bearish-20ema',
    name: 'SUPERTREND(Bearish) + 20 EMA',
    category: 'Supertrend',
    direction: 'bearish',
    prompt: 'supertrend(10,3) = bearish and abs(close - ema(20)) / ema(20) * 100 <= 0.5',
    altPrompt: '5 minute supertrend(10,3) = bearish and abs(5 minute close - 5 minute ema(20)) / 5 minute ema(20) * 100 <= 0.5',
    altTimeframe: '5m',
    defaultTimeframe: '1D',
    description: 'Bearish Supertrend(10,3) downtrend with price retesting within 0.5% of the 20 EMA resistance.',
  },
  {
    id: 'rsi-divergence',
    name: 'RSI (for Divergence)',
    category: 'Momentum',
    direction: 'bullish',
    prompt: 'rsi(14) < 35',
    defaultTimeframe: '1D',
    description: 'Oversold RSI(14) zone below 35 to screen candidates for bullish RSI divergence reversals.',
  },
  {
    id: 'ma-crossover-9-21-200',
    name: '9:21:200 MA Crossover',
    category: 'MA Crossover',
    direction: 'bullish',
    prompt: '([9 day EMA] crosses above [21 day EMA]) AND ([Close] > [200 day SMA])',
    defaultTimeframe: '1D',
    description: 'Fresh bullish 9 EMA crossing above 21 EMA while trading above the 200 SMA long-term trend filter.',
  },
  {
    id: 'ema-crossover-9-21-50',
    name: '9:21:50 EMA Crossover',
    category: 'MA Crossover',
    direction: 'bullish',
    prompt: '([9 day EMA] crosses above [21 day EMA]) AND ([Close] > [50 day EMA])',
    defaultTimeframe: '1D',
    description: 'Swing momentum ignition: 9 EMA crossing above 21 EMA with price holding above 50 EMA.',
  },
];

export interface FormulaMetricSnapshot {
  close: number;
  prevClose: number;
  changePct: number;
  volume: number;
  volRatio: number;
  bbUpper: number | null;
  bbLower: number | null;
  bbMid: number | null;
  bbBandwidthPct: number | null;
  sma200: number | null;
  ema9: number | null;
  ema21: number | null;
  ema20: number | null;
  ema50: number | null;
  vwap: number | null;
  distVwapPct: number | null;
  distEma20Pct: number | null;
  supertrendVal: number | null;
  supertrendDir: 'bullish' | 'bearish' | null;
  rsi14: number | null;
}

// ---------------------------------------------------------------------------
// Fast memoized indicator series cache per candle array
// ---------------------------------------------------------------------------

interface SeriesCache {
  candles: OHLCVCandle[];
  timeframe: Timeframe;
  sma: Map<string, (number | null)[]>;
  ema: Map<string, (number | null)[]>;
  wma: Map<number, (number | null)[]>;
  rsi: Map<number, (number | null)[]>;
  atr: Map<number, (number | null)[]>;
  bb: Map<string, { upper: (number | null)[]; mid: (number | null)[]; lower: (number | null)[] }>;
  supertrend: Map<string, { value: (number | null)[]; dir: (number | null)[] }>;
  vwap: (number | null)[] | null;
}

function createSeriesCache(candles: OHLCVCandle[], timeframe: Timeframe): SeriesCache {
  return {
    candles,
    timeframe,
    sma: new Map(),
    ema: new Map(),
    wma: new Map(),
    rsi: new Map(),
    atr: new Map(),
    bb: new Map(),
    supertrend: new Map(),
    vwap: null,
  };
}

function calcSmaArray(values: number[], period: number): (number | null)[] {
  const n = values.length;
  const p = Math.max(1, Math.round(period));
  const out: (number | null)[] = new Array(n).fill(null);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += values[i];
    if (i >= p) sum -= values[i - p];
    if (i >= p - 1) out[i] = sum / p;
  }
  return out;
}

function calcEmaArray(values: number[], period: number): (number | null)[] {
  const n = values.length;
  const p = Math.max(1, Math.round(period));
  const out: (number | null)[] = new Array(n).fill(null);
  if (n < p) return out;
  const k = 2 / (p + 1);
  let sum = 0;
  for (let i = 0; i < p; i++) sum += values[i];
  let prev = sum / p;
  out[p - 1] = prev;
  for (let i = p; i < n; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

function getSma(cache: SeriesCache, period: number, field: 'close' | 'volume' = 'close'): (number | null)[] {
  const key = `${field}:${period}`;
  const existing = cache.sma.get(key);
  if (existing) return existing;
  const vals = cache.candles.map((c) => (field === 'volume' ? c.volume : c.close));
  const res = calcSmaArray(vals, period);
  cache.sma.set(key, res);
  return res;
}

function getEma(cache: SeriesCache, period: number, field: 'close' | 'volume' = 'close'): (number | null)[] {
  const key = `${field}:${period}`;
  const existing = cache.ema.get(key);
  if (existing) return existing;
  const vals = cache.candles.map((c) => (field === 'volume' ? c.volume : c.close));
  const res = calcEmaArray(vals, period);
  cache.ema.set(key, res);
  return res;
}

function getRsi(cache: SeriesCache, period: number): (number | null)[] {
  const p = Math.max(2, Math.round(period));
  const existing = cache.rsi.get(p);
  if (existing) return existing;
  const candles = cache.candles;
  const n = candles.length;
  const out: (number | null)[] = new Array(n).fill(null);
  if (n <= p) {
    cache.rsi.set(p, out);
    return out;
  }
  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= p; i++) {
    const d = candles[i].close - candles[i - 1].close;
    if (d >= 0) gainSum += d;
    else lossSum += -d;
  }
  let avgGain = gainSum / p;
  let avgLoss = lossSum / p;
  out[p] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  for (let i = p + 1; i < n; i++) {
    const d = candles[i].close - candles[i - 1].close;
    const gain = d > 0 ? d : 0;
    const loss = d < 0 ? -d : 0;
    avgGain = (avgGain * (p - 1) + gain) / p;
    avgLoss = (avgLoss * (p - 1) + loss) / p;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  cache.rsi.set(p, out);
  return out;
}

function getAtr(cache: SeriesCache, period: number): (number | null)[] {
  const p = Math.max(2, Math.round(period));
  const existing = cache.atr.get(p);
  if (existing) return existing;
  const candles = cache.candles;
  const n = candles.length;
  const out: (number | null)[] = new Array(n).fill(null);
  if (n <= p) {
    cache.atr.set(p, out);
    return out;
  }
  const tr: number[] = new Array(n).fill(0);
  tr[0] = candles[0].high - candles[0].low;
  for (let i = 1; i < n; i++) {
    const c = candles[i];
    const pc = candles[i - 1].close;
    tr[i] = Math.max(c.high - c.low, Math.abs(c.high - pc), Math.abs(c.low - pc));
  }
  let sum = 0;
  for (let i = 1; i <= p; i++) sum += tr[i];
  let prev = sum / p;
  out[p] = prev;
  for (let i = p + 1; i < n; i++) {
    prev = (prev * (p - 1) + tr[i]) / p;
    out[i] = prev;
  }
  cache.atr.set(p, out);
  return out;
}

function getBollinger(
  cache: SeriesCache,
  period: number,
  mult: number
): { upper: (number | null)[]; mid: (number | null)[]; lower: (number | null)[] } {
  const p = Math.max(2, Math.round(period));
  const key = `${p}:${mult}`;
  const existing = cache.bb.get(key);
  if (existing) return existing;

  const candles = cache.candles;
  const n = candles.length;
  const upper: (number | null)[] = new Array(n).fill(null);
  const mid: (number | null)[] = new Array(n).fill(null);
  const lower: (number | null)[] = new Array(n).fill(null);

  for (let i = p - 1; i < n; i++) {
    let sum = 0;
    for (let j = i - p + 1; j <= i; j++) sum += candles[j].close;
    const mean = sum / p;
    let sq = 0;
    for (let j = i - p + 1; j <= i; j++) {
      const diff = candles[j].close - mean;
      sq += diff * diff;
    }
    const sd = Math.sqrt(sq / p);
    mid[i] = mean;
    upper[i] = mean + mult * sd;
    lower[i] = mean - mult * sd;
  }

  const res = { upper, mid, lower };
  cache.bb.set(key, res);
  return res;
}

function getSupertrend(
  cache: SeriesCache,
  period: number,
  mult: number
): { value: (number | null)[]; dir: (number | null)[] } {
  const p = Math.max(2, Math.round(period));
  const key = `${p}:${mult}`;
  const existing = cache.supertrend.get(key);
  if (existing) return existing;

  const candles = cache.candles;
  const n = candles.length;
  const atr = getAtr(cache, p);
  const value: (number | null)[] = new Array(n).fill(null);
  const dir: (number | null)[] = new Array(n).fill(null); // 1 = bullish, -1 = bearish

  let prevFinalUpper = 0;
  let prevFinalLower = 0;
  let prevDir = 1;
  let started = false;

  for (let i = 0; i < n; i++) {
    const a = atr[i];
    if (a === null) continue;
    const hl2 = (candles[i].high + candles[i].low) / 2;
    const basicUpper = hl2 + mult * a;
    const basicLower = hl2 - mult * a;

    if (!started) {
      prevFinalUpper = basicUpper;
      prevFinalLower = basicLower;
      prevDir = candles[i].close >= hl2 ? 1 : -1;
      started = true;
    } else {
      const prevClose = candles[i - 1].close;
      const finalUpper =
        basicUpper < prevFinalUpper || prevClose > prevFinalUpper ? basicUpper : prevFinalUpper;
      const finalLower =
        basicLower > prevFinalLower || prevClose < prevFinalLower ? basicLower : prevFinalLower;

      if (prevDir === -1 && candles[i].close > prevFinalUpper) {
        prevDir = 1;
      } else if (prevDir === 1 && candles[i].close < prevFinalLower) {
        prevDir = -1;
      }

      prevFinalUpper = finalUpper;
      prevFinalLower = finalLower;
    }

    dir[i] = prevDir;
    value[i] = prevDir === 1 ? prevFinalLower : prevFinalUpper;
  }

  const res = { value, dir };
  cache.supertrend.set(key, res);
  return res;
}

function getVwap(cache: SeriesCache): (number | null)[] {
  if (cache.vwap) return cache.vwap;
  const candles = cache.candles;
  const n = candles.length;
  const out: (number | null)[] = new Array(n).fill(null);
  const isIntraday = cache.timeframe === '5m' || cache.timeframe === '15m' || cache.timeframe === '1H';

  if (isIntraday) {
    let cumPv = 0;
    let cumV = 0;
    let curDay = '';
    for (let i = 0; i < n; i++) {
      const c = candles[i];
      const dayKey = new Date((c.time + 19_800) * 1000).toISOString().slice(0, 10);
      if (dayKey !== curDay) {
        cumPv = 0;
        cumV = 0;
        curDay = dayKey;
      }
      const tp = (c.high + c.low + c.close) / 3;
      const v = c.volume > 0 ? c.volume : 1;
      cumPv += tp * v;
      cumV += v;
      out[i] = cumV > 0 ? cumPv / cumV : tp;
    }
  } else {
    // Rolling 20-bar VWAP for Daily / Weekly charts
    const win = 20;
    for (let i = 0; i < n; i++) {
      const start = Math.max(0, i - win + 1);
      let pv = 0;
      let vol = 0;
      for (let j = start; j <= i; j++) {
        const tp = (candles[j].high + candles[j].low + candles[j].close) / 3;
        const v = candles[j].volume > 0 ? candles[j].volume : 1;
        pv += tp * v;
        vol += v;
      }
      out[i] = vol > 0 ? pv / vol : candles[i].close;
    }
  }

  cache.vwap = out;
  return out;
}

// ---------------------------------------------------------------------------
// Chartink Formula Normalizer, Tokenizer & Safe Recursive-Descent Parser
// ---------------------------------------------------------------------------

/**
 * Detect if a formula explicitly mentions an intraday timeframe (e.g. "5 minute ...").
 */
export function detectFormulaTimeframeHint(formula: string): Timeframe | null {
  const lower = formula.toLowerCase();
  if (/\b5\s*(min|minute|minutes|m)\b/.test(lower)) return '5m';
  if (/\b15\s*(min|minute|minutes|m)\b/.test(lower)) return '15m';
  if (/\b(1\s*hour|60\s*min|hourly)\b/.test(lower)) return '1H';
  if (/\bweekly\b/.test(lower)) return '1W';
  return null;
}

/**
 * Normalize natural Chartink syntax into clean canonical tokens:
 * - `[9 day EMA]` -> `ema(9)`
 * - `[200 day SMA]` -> `sma(200)`
 * - `[Close]` -> `close`
 * - `5 minute supertrend(10,3)` -> `supertrend(10,3)`
 * - `bollinger upper band(20,2)` -> `bb_upper(20,2)`
 * - `bollinger lower band(20,2)` -> `bb_lower(20,2)`
 * - `bollinger middle band(20,2)` -> `bb_mid(20,2)`
 * - `crosses above` -> `CROSS_ABOVE`
 * - `crosses below` -> `CROSS_BELOW`
 */
function normalizeChartinkFormula(raw: string): string {
  let s = raw.trim();

  // Strip optional timeframe prefixes like "5 minute ", "15 min ", "1 hour ", "daily ", "latest "
  s = s.replace(/\b(\d+\s*(?:minutes?|mins?)|1\s*hour|hourly|daily|weekly|latest)\s+/gi, '');

  // Convert Chartink bracket expressions: [9 day EMA], [200 day SMA], [Close], [RSI(14)], [VWAP]
  s = s.replace(/\[([^\]]+)\]/g, (_match, inner: string) => {
    const clean = inner.trim().toLowerCase().replace(/\s+/g, ' ');

    // e.g. "9 day ema" / "21 ema" / "50 period ema"
    const maMatch = clean.match(/^(\d+)\s*(?:day|days|bar|bars|period|periods|min|minute|minutes)?\s*(ema|sma|wma)$/);
    if (maMatch) {
      return `${maMatch[2]}(${maMatch[1]})`;
    }
    // e.g. "ema 20" / "sma 200"
    const revMaMatch = clean.match(/^(ema|sma|wma|rsi|atr)\s*(\d+)$/);
    if (revMaMatch) {
      return `${revMaMatch[1]}(${revMaMatch[2]})`;
    }
    // e.g. "prev close" / "previous close"
    const prevMatch = clean.match(/^(?:prev|previous|1\s*day\s*ago)\s+(open|high|low|close|volume)$/);
    if (prevMatch) {
      return `prev_${prevMatch[1]}`;
    }
    return clean;
  });

  // Normalize multi-word indicator names
  s = s.replace(/bollinger\s+upper\s+band\s*\(/gi, 'bb_upper(');
  s = s.replace(/bollinger\s+lower\s+band\s*\(/gi, 'bb_lower(');
  s = s.replace(/bollinger\s+(?:middle|mid)\s+band\s*\(/gi, 'bb_mid(');
  s = s.replace(/upper\s+bollinger\s+band\s*\(/gi, 'bb_upper(');
  s = s.replace(/lower\s+bollinger\s+band\s*\(/gi, 'bb_lower(');
  s = s.replace(/\b(?:prev|previous)\s+(open|high|low|close|volume)\b/gi, 'prev_$1');

  // Normalize multi-word crossover operators
  s = s.replace(/\bcross(?:es|ed)?\s+above\b/gi, ' cross_above ');
  s = s.replace(/\bcross(?:es|ed)?\s+below\b/gi, ' cross_below ');

  // Normalize common aliases
  s = s.replace(/\b&&\b|&&/g, ' and ');
  s = s.replace(/\|\|/g, ' or ');

  return s;
}

type TokenKind = 'NUM' | 'IDENT' | 'OP' | 'LPAREN' | 'RPAREN' | 'COMMA' | 'EOF';
interface Token {
  kind: TokenKind;
  value: string;
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const n = input.length;

  while (i < n) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ kind: 'LPAREN', value: '(' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ kind: 'RPAREN', value: ')' });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ kind: 'COMMA', value: ',' });
      i++;
      continue;
    }

    const two = input.slice(i, i + 2);
    if (two === '>=' || two === '<=' || two === '==' || two === '!=') {
      tokens.push({ kind: 'OP', value: two });
      i += 2;
      continue;
    }
    if (ch === '>' || ch === '<' || ch === '=' || ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ kind: 'OP', value: ch });
      i++;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let start = i;
      while (i < n && /[0-9.]/.test(input[i])) i++;
      tokens.push({ kind: 'NUM', value: input.slice(start, i) });
      continue;
    }

    if (/[A-Za-z_]/.test(ch)) {
      let start = i;
      while (i < n && /[A-Za-z0-9_]/.test(input[i])) i++;
      tokens.push({ kind: 'IDENT', value: input.slice(start, i).toLowerCase() });
      continue;
    }

    throw new Error(`Unexpected character "${ch}" at position ${i + 1}`);
  }

  tokens.push({ kind: 'EOF', value: '' });
  return tokens;
}

type ExprNode =
  | { type: 'num'; value: number }
  | { type: 'trend_const'; value: 1 | -1 }
  | { type: 'ident'; name: string }
  | { type: 'call'; name: string; args: ExprNode[] }
  | { type: 'unary'; op: '-' | 'not'; expr: ExprNode }
  | { type: 'binary'; op: string; left: ExprNode; right: ExprNode };

class FormulaParser {
  private pos = 0;
  constructor(private readonly tokens: Token[]) {}

  private peek(): Token {
    return this.tokens[this.pos] ?? { kind: 'EOF', value: '' };
  }

  private consume(): Token {
    const t = this.peek();
    this.pos++;
    return t;
  }

  parse(): ExprNode {
    const node = this.parseOr();
    if (this.peek().kind !== 'EOF') {
      throw new Error(`Unexpected token "${this.peek().value}"`);
    }
    return node;
  }

  private parseOr(): ExprNode {
    let left = this.parseAnd();
    while (this.peek().kind === 'IDENT' && this.peek().value === 'or') {
      this.consume();
      const right = this.parseAnd();
      left = { type: 'binary', op: 'or', left, right };
    }
    return left;
  }

  private parseAnd(): ExprNode {
    let left = this.parseNot();
    while (this.peek().kind === 'IDENT' && this.peek().value === 'and') {
      this.consume();
      const right = this.parseNot();
      left = { type: 'binary', op: 'and', left, right };
    }
    return left;
  }

  private parseNot(): ExprNode {
    if (this.peek().kind === 'IDENT' && this.peek().value === 'not') {
      this.consume();
      return { type: 'unary', op: 'not', expr: this.parseNot() };
    }
    return this.parseComparison();
  }

  private parseComparison(): ExprNode {
    let left = this.parseAddSub();
    while (
      (this.peek().kind === 'OP' &&
        ['>', '>=', '<', '<=', '=', '==', '!='].includes(this.peek().value)) ||
      (this.peek().kind === 'IDENT' &&
        (this.peek().value === 'cross_above' || this.peek().value === 'cross_below'))
    ) {
      const op = this.consume().value;
      const right = this.parseAddSub();
      left = { type: 'binary', op, left, right };
    }
    return left;
  }

  private parseAddSub(): ExprNode {
    let left = this.parseMulDiv();
    while (this.peek().kind === 'OP' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.consume().value;
      const right = this.parseMulDiv();
      left = { type: 'binary', op, left, right };
    }
    return left;
  }

  private parseMulDiv(): ExprNode {
    let left = this.parseUnary();
    while (this.peek().kind === 'OP' && (this.peek().value === '*' || this.peek().value === '/')) {
      const op = this.consume().value;
      const right = this.parseUnary();
      left = { type: 'binary', op, left, right };
    }
    return left;
  }

  private parseUnary(): ExprNode {
    if (this.peek().kind === 'OP' && this.peek().value === '-') {
      this.consume();
      return { type: 'unary', op: '-', expr: this.parseUnary() };
    }
    if (this.peek().kind === 'OP' && this.peek().value === '+') {
      this.consume();
      return this.parseUnary();
    }
    return this.parsePrimary();
  }

  private parsePrimary(): ExprNode {
    const t = this.peek();

    if (t.kind === 'NUM') {
      this.consume();
      const val = Number(t.value);
      if (!Number.isFinite(val)) throw new Error(`Invalid number "${t.value}"`);
      return { type: 'num', value: val };
    }

    if (t.kind === 'LPAREN') {
      this.consume();
      const inner = this.parseOr();
      if (this.peek().kind !== 'RPAREN') {
        throw new Error('Missing closing parenthesis ")"');
      }
      this.consume();
      return inner;
    }

    if (t.kind === 'IDENT') {
      this.consume();
      if (t.value === 'bullish' || t.value === 'up') {
        return { type: 'trend_const', value: 1 };
      }
      if (t.value === 'bearish' || t.value === 'down') {
        return { type: 'trend_const', value: -1 };
      }
      if (this.peek().kind === 'LPAREN') {
        this.consume();
        const args: ExprNode[] = [];
        if (this.peek().kind !== 'RPAREN') {
          args.push(this.parseAddSub());
          while (this.peek().kind === 'COMMA') {
            this.consume();
            args.push(this.parseAddSub());
          }
        }
        if (this.peek().kind !== 'RPAREN') {
          throw new Error(`Missing closing ")" for ${t.value}(...)`);
        }
        this.consume();
        return { type: 'call', name: t.value, args };
      }
      return { type: 'ident', name: t.value };
    }

    throw new Error(`Unexpected token "${t.value || 'end of formula'}"`);
  }
}

export interface CompiledFormula {
  raw: string;
  normalized: string;
  ast: ExprNode;
  hasCrossover: boolean;
}

function containsCrossover(node: ExprNode): boolean {
  if (node.type === 'binary') {
    if (node.op === 'cross_above' || node.op === 'cross_below') return true;
    return containsCrossover(node.left) || containsCrossover(node.right);
  }
  if (node.type === 'unary') return containsCrossover(node.expr);
  return false;
}

export function compileChartinkFormula(
  formula: string
): { compiled: CompiledFormula | null; error: string | null } {
  const trimmed = formula.trim();
  if (!trimmed) {
    return { compiled: null, error: 'Enter a Chartink formula to scan stocks.' };
  }
  try {
    const normalized = normalizeChartinkFormula(trimmed);
    const tokens = tokenize(normalized);
    const ast = new FormulaParser(tokens).parse();
    return {
      compiled: {
        raw: trimmed,
        normalized,
        ast,
        hasCrossover: containsCrossover(ast),
      },
      error: null,
    };
  } catch (err) {
    return {
      compiled: null,
      error: err instanceof Error ? err.message : 'Unable to parse formula',
    };
  }
}

function evalNumber(node: ExprNode, cache: SeriesCache, idx: number, preferTrendDir = false): number | null {
  const candles = cache.candles;
  if (idx < 0 || idx >= candles.length) return null;
  const bar = candles[idx];

  switch (node.type) {
    case 'num':
      return node.value;
    case 'trend_const':
      return node.value;
    case 'ident': {
      switch (node.name) {
        case 'close':
        case 'ltp':
        case 'price':
          return bar.close;
        case 'open':
          return bar.open;
        case 'high':
          return bar.high;
        case 'low':
          return bar.low;
        case 'volume':
        case 'vol':
          return bar.volume;
        case 'hl2':
          return (bar.high + bar.low) / 2;
        case 'hlc3':
          return (bar.high + bar.low + bar.close) / 3;
        case 'prev_close':
          return idx > 0 ? candles[idx - 1].close : null;
        case 'prev_open':
          return idx > 0 ? candles[idx - 1].open : null;
        case 'prev_high':
          return idx > 0 ? candles[idx - 1].high : null;
        case 'prev_low':
          return idx > 0 ? candles[idx - 1].low : null;
        case 'prev_volume':
          return idx > 0 ? candles[idx - 1].volume : null;
        case 'vwap':
          return getVwap(cache)[idx];
        default:
          return null;
      }
    }
    case 'call': {
      const argNum = (pos: number, fallback: number): number => {
        const a = node.args[pos];
        if (!a) return fallback;
        const v = evalNumber(a, cache, idx, false);
        return v !== null && Number.isFinite(v) ? v : fallback;
      };

      switch (node.name) {
        case 'abs': {
          const v = node.args[0] ? evalNumber(node.args[0], cache, idx, false) : null;
          return v === null ? null : Math.abs(v);
        }
        case 'min': {
          const a = node.args[0] ? evalNumber(node.args[0], cache, idx, false) : null;
          const b = node.args[1] ? evalNumber(node.args[1], cache, idx, false) : null;
          return a === null || b === null ? null : Math.min(a, b);
        }
        case 'max': {
          const a = node.args[0] ? evalNumber(node.args[0], cache, idx, false) : null;
          const b = node.args[1] ? evalNumber(node.args[1], cache, idx, false) : null;
          return a === null || b === null ? null : Math.max(a, b);
        }
        case 'sma': {
          // Support both sma(200) and sma(volume, 20)
          if (node.args.length >= 2 && node.args[0].type === 'ident' && (node.args[0].name === 'volume' || node.args[0].name === 'vol')) {
            return getSma(cache, argNum(1, 20), 'volume')[idx];
          }
          return getSma(cache, argNum(0, 20), 'close')[idx];
        }
        case 'ema': {
          if (node.args.length >= 2 && node.args[0].type === 'ident' && (node.args[0].name === 'volume' || node.args[0].name === 'vol')) {
            return getEma(cache, argNum(1, 20), 'volume')[idx];
          }
          return getEma(cache, argNum(0, 20), 'close')[idx];
        }
        case 'rsi':
          return getRsi(cache, argNum(0, 14))[idx];
        case 'atr':
          return getAtr(cache, argNum(0, 14))[idx];
        case 'bb_upper':
          return getBollinger(cache, argNum(0, 20), argNum(1, 2)).upper[idx];
        case 'bb_lower':
          return getBollinger(cache, argNum(0, 20), argNum(1, 2)).lower[idx];
        case 'bb_mid':
          return getBollinger(cache, argNum(0, 20), argNum(1, 2)).mid[idx];
        case 'bb_width': {
          const bb = getBollinger(cache, argNum(0, 20), argNum(1, 2));
          const u = bb.upper[idx];
          const l = bb.lower[idx];
          const m = bb.mid[idx];
          if (u === null || l === null || m === null || m === 0) return null;
          return ((u - l) / m) * 100;
        }
        case 'supertrend': {
          const st = getSupertrend(cache, argNum(0, 10), argNum(1, 3));
          return preferTrendDir ? st.dir[idx] : st.value[idx];
        }
        case 'vwap':
          return getVwap(cache)[idx];
        default:
          return null;
      }
    }
    case 'unary': {
      if (node.op === '-') {
        const v = evalNumber(node.expr, cache, idx, false);
        return v === null ? null : -v;
      }
      return null;
    }
    case 'binary': {
      const l = evalNumber(node.left, cache, idx, false);
      const r = evalNumber(node.right, cache, idx, false);
      if (l === null || r === null) return null;
      switch (node.op) {
        case '+':
          return l + r;
        case '-':
          return l - r;
        case '*':
          return l * r;
        case '/':
          return Math.abs(r) < 1e-12 ? null : l / r;
        default:
          return null;
      }
    }
  }
}

function evalBoolean(node: ExprNode, cache: SeriesCache, idx: number, crossoverLookback = 1): boolean {
  if (idx < 0 || idx >= cache.candles.length) return false;

  if (node.type === 'unary' && node.op === 'not') {
    return !evalBoolean(node.expr, cache, idx, crossoverLookback);
  }

  if (node.type === 'binary') {
    if (node.op === 'and') {
      return (
        evalBoolean(node.left, cache, idx, crossoverLookback) &&
        evalBoolean(node.right, cache, idx, crossoverLookback)
      );
    }
    if (node.op === 'or') {
      return (
        evalBoolean(node.left, cache, idx, crossoverLookback) ||
        evalBoolean(node.right, cache, idx, crossoverLookback)
      );
    }
    if (node.op === 'cross_above' || node.op === 'cross_below') {
      const lookback = Math.max(1, Math.min(10, Math.round(crossoverLookback)));
      for (let offset = 0; offset < lookback; offset++) {
        const curIdx = idx - offset;
        if (curIdx <= 0) break;
        const prevL = evalNumber(node.left, cache, curIdx - 1, false);
        const prevR = evalNumber(node.right, cache, curIdx - 1, false);
        const curL = evalNumber(node.left, cache, curIdx, false);
        const curR = evalNumber(node.right, cache, curIdx, false);
        if (prevL === null || prevR === null || curL === null || curR === null) continue;
        if (node.op === 'cross_above' && prevL <= prevR && curL > curR) return true;
        if (node.op === 'cross_below' && prevL >= prevR && curL < curR) return true;
      }
      return false;
    }

    const isTrendCompare =
      node.left.type === 'trend_const' || node.right.type === 'trend_const';
    const l = evalNumber(node.left, cache, idx, isTrendCompare);
    const r = evalNumber(node.right, cache, idx, isTrendCompare);
    if (l === null || r === null) return false;

    switch (node.op) {
      case '>':
        return l > r;
      case '>=':
        return l >= r;
      case '<':
        return l < r;
      case '<=':
        return l <= r;
      case '=':
      case '==':
        return Math.abs(l - r) < 1e-6;
      case '!=':
        return Math.abs(l - r) >= 1e-6;
      default:
        return false;
    }
  }

  const num = evalNumber(node, cache, idx, false);
  return num !== null && num !== 0;
}

export function evaluateFormulaOnCandles(
  compiled: CompiledFormula,
  candles: OHLCVCandle[],
  timeframe: Timeframe,
  crossoverLookback = 1
): { matched: boolean; metrics: FormulaMetricSnapshot | null } {
  if (candles.length < 5) return { matched: false, metrics: null };
  const cache = createSeriesCache(candles, timeframe);
  const lastIdx = candles.length - 1;
  const matched = evalBoolean(compiled.ast, cache, lastIdx, crossoverLookback);

  const c = candles[lastIdx];
  const prev = candles[Math.max(0, lastIdx - 1)];
  const bb = getBollinger(cache, 20, 2);
  const sma200 = getSma(cache, 200)[lastIdx];
  const ema9 = getEma(cache, 9)[lastIdx];
  const ema20 = getEma(cache, 20)[lastIdx];
  const ema21 = getEma(cache, 21)[lastIdx];
  const ema50 = getEma(cache, 50)[lastIdx];
  const vwap = getVwap(cache)[lastIdx];
  const st = getSupertrend(cache, 10, 3);
  const rsi14 = getRsi(cache, 14)[lastIdx];
  const avgVol20 = getSma(cache, 20, 'volume')[lastIdx];

  const bbUpper = bb.upper[lastIdx];
  const bbLower = bb.lower[lastIdx];
  const bbMid = bb.mid[lastIdx];
  const bbBandwidthPct =
    bbUpper !== null && bbLower !== null && bbMid !== null && bbMid > 0
      ? ((bbUpper - bbLower) / bbMid) * 100
      : null;

  const distVwapPct = vwap !== null && vwap > 0 ? ((c.close - vwap) / vwap) * 100 : null;
  const distEma20Pct = ema20 !== null && ema20 > 0 ? ((c.close - ema20) / ema20) * 100 : null;

  return {
    matched,
    metrics: {
      close: c.close,
      prevClose: prev.close,
      changePct: prev.close > 0 ? ((c.close - prev.close) / prev.close) * 100 : 0,
      volume: c.volume,
      volRatio: avgVol20 && avgVol20 > 0 ? c.volume / avgVol20 : 1,
      bbUpper,
      bbLower,
      bbMid,
      bbBandwidthPct,
      sma200,
      ema9,
      ema21,
      ema20,
      ema50,
      vwap,
      distVwapPct,
      distEma20Pct,
      supertrendVal: st.value[lastIdx],
      supertrendDir: st.dir[lastIdx] === 1 ? 'bullish' : st.dir[lastIdx] === -1 ? 'bearish' : null,
      rsi14,
    },
  };
}

const ALL_PROMPTS_KEY = 'tradeforge_chartink_prompts_v2';
const CUSTOM_PROMPTS_KEY = 'tradeforge_chartink_custom_prompts_v1';

export function loadAllChartinkPrompts(): ChartinkPromptItem[] {
  try {
    const raw = localStorage.getItem(ALL_PROMPTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.filter(
          (p): p is ChartinkPromptItem =>
            p && typeof p.id === 'string' && typeof p.name === 'string' && typeof p.prompt === 'string'
        );
      }
    }
    // Migrate any earlier custom prompts seamlessly
    const legacyCustom = loadCustomChartinkPrompts();
    return [...DEFAULT_CHARTINK_PROMPTS, ...legacyCustom];
  } catch {
    return DEFAULT_CHARTINK_PROMPTS.slice();
  }
}

export function saveAllChartinkPrompts(items: ChartinkPromptItem[]): void {
  try {
    localStorage.setItem(ALL_PROMPTS_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

export function resetAllChartinkPrompts(): ChartinkPromptItem[] {
  try {
    localStorage.removeItem(ALL_PROMPTS_KEY);
  } catch {
    // ignore
  }
  return DEFAULT_CHARTINK_PROMPTS.slice();
}

export function loadCustomChartinkPrompts(): ChartinkPromptItem[] {
  try {
    const raw = localStorage.getItem(CUSTOM_PROMPTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is ChartinkPromptItem =>
        p && typeof p.id === 'string' && typeof p.name === 'string' && typeof p.prompt === 'string'
    );
  } catch {
    return [];
  }
}

export function saveCustomChartinkPrompts(items: ChartinkPromptItem[]): void {
  try {
    localStorage.setItem(CUSTOM_PROMPTS_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

export interface HoverPreviewSeries {
  candles: OHLCVCandle[];
  bbUpper: (number | null)[];
  bbLower: (number | null)[];
  ema9: (number | null)[];
  ema20: (number | null)[];
  ema21: (number | null)[];
  sma200: (number | null)[];
  vwap: (number | null)[];
  supertrendVal: (number | null)[];
  supertrendDir: (number | null)[];
  rsi14: (number | null)[];
}

export function computeHoverPreviewSeries(
  candles: OHLCVCandle[],
  timeframe: Timeframe,
  maxBars = 50
): HoverPreviewSeries | null {
  if (candles.length < 2) return null;
  const cache = createSeriesCache(candles, timeframe);
  const bb = getBollinger(cache, 20, 2);
  const ema9 = getEma(cache, 9);
  const ema20 = getEma(cache, 20);
  const ema21 = getEma(cache, 21);
  const sma200 = getSma(cache, 200);
  const vwap = getVwap(cache);
  const st = getSupertrend(cache, 10, 3);
  const rsi14 = getRsi(cache, 14);
  const start = Math.max(0, candles.length - maxBars);
  return {
    candles: candles.slice(start),
    bbUpper: bb.upper.slice(start),
    bbLower: bb.lower.slice(start),
    ema9: ema9.slice(start),
    ema20: ema20.slice(start),
    ema21: ema21.slice(start),
    sma200: sma200.slice(start),
    vwap: vwap.slice(start),
    supertrendVal: st.value.slice(start),
    supertrendDir: st.dir.slice(start),
    rsi14: rsi14.slice(start),
  };
}

