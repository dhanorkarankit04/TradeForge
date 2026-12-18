import {
  DetectedCandlestickPattern,
  DetectedChartPattern,
  IndicatorSeriesPack,
  MACrossoverConfig,
  MACrossoverResult,
  MACrossoverSignal,
  MACrossoverTrade,
  MovingAverageType,
  OHLCVCandle,
  PriceLevel,
  TechnicalObservation,
  TechnicalSnapshot,
  Timeframe,
} from '../types/tradeforge';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function calcSMA(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (period <= 0 || values.length < period) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = round2(sum / period);
  }
  return out;
}

export function calcEMA(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (period <= 0 || values.length < period) return out;
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  let ema = sum / period;
  out[period - 1] = round2(ema);
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = round2(ema);
  }
  return out;
}

// Pine Script v5 ta.wma(source, length)
export function calcWMA(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  const len = Math.max(1, Math.floor(period));
  if (values.length < len) return out;
  const denom = (len * (len + 1)) / 2;
  for (let i = len - 1; i < values.length; i++) {
    let weightedSum = 0;
    for (let j = 0; j < len; j++) {
      weightedSum += values[i - j] * (len - j);
    }
    out[i] = round2(weightedSum / denom);
  }
  return out;
}

// Pine Script v5 ta.vwma(source, length) = sma(close * volume, length) / sma(volume, length)
export function calcVWMA(candles: OHLCVCandle[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(candles.length).fill(null);
  const len = Math.max(1, Math.floor(period));
  if (candles.length < len) return out;
  let pvSum = 0;
  let volSum = 0;
  let closeSum = 0;
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const v = Math.max(0, c.volume);
    pvSum += c.close * v;
    volSum += v;
    closeSum += c.close;
    if (i >= len) {
      const old = candles[i - len];
      const oldV = Math.max(0, old.volume);
      pvSum -= old.close * oldV;
      volSum -= oldV;
      closeSum -= old.close;
    }
    if (i >= len - 1) {
      out[i] = volSum > 0 ? round2(pvSum / volSum) : round2(closeSum / len);
    }
  }
  return out;
}

// Pine Script v5 f_ma(_source, _length, _type)
export function calcMovingAverage(
  candles: OHLCVCandle[],
  length: number,
  maType: MovingAverageType
): (number | null)[] {
  const len = Math.max(1, Math.floor(length));
  const closes = candles.map((c) => c.close);
  switch (maType) {
    case 'EMA':
      return calcEMA(closes, len);
    case 'WMA':
      return calcWMA(closes, len);
    case 'VWMA':
      return calcVWMA(candles, len);
    case 'SMA':
    default:
      return calcSMA(closes, len);
  }
}

/**
 * Exact Pine Script v5 "Moving Average Crossover Strategy" port:
 *   fastMA = f_ma(close, fastLength, maType)
 *   slowMA = f_ma(close, slowLength, maType)
 *   longCondition = ta.crossover(fastMA, slowMA)   -> strategy.entry("Long Entry", strategy.long) + "Buy" label at low
 *   exitCondition = ta.crossunder(fastMA, slowMA)  -> strategy.close("Long Entry") + "Sell" label at high
 */
export function computeMACrossoverStrategy(
  candles: OHLCVCandle[],
  rawConfig: MACrossoverConfig
): MACrossoverResult {
  const config: MACrossoverConfig = {
    fastLength: Math.max(1, Math.min(300, Math.floor(rawConfig.fastLength || 9))),
    slowLength: Math.max(1, Math.min(500, Math.floor(rawConfig.slowLength || 21))),
    maType: rawConfig.maType,
  };

  const fastMA = calcMovingAverage(candles, config.fastLength, config.maType);
  const slowMA = calcMovingAverage(candles, config.slowLength, config.maType);
  const signals: MACrossoverSignal[] = [];
  const trades: MACrossoverTrade[] = [];

  let openEntry: { barIndex: number; time: number; price: number } | null = null;
  let tradeSeq = 1;

  for (let i = 1; i < candles.length; i++) {
    const prevFast = fastMA[i - 1];
    const prevSlow = slowMA[i - 1];
    const currFast = fastMA[i];
    const currSlow = slowMA[i];
    if (prevFast === null || prevSlow === null || currFast === null || currSlow === null) {
      continue;
    }

    const longCondition = prevFast <= prevSlow && currFast > currSlow;
    const exitCondition = prevFast >= prevSlow && currFast < currSlow;
    const bar = candles[i];

    if (longCondition) {
      signals.push({
        type: 'buy',
        label: 'Buy',
        time: bar.time,
        barIndex: i,
        price: bar.low,
        close: bar.close,
        fastMA: currFast,
        slowMA: currSlow,
      });
      if (!openEntry) {
        openEntry = { barIndex: i, time: bar.time, price: bar.close };
      }
    }

    if (exitCondition) {
      signals.push({
        type: 'sell',
        label: 'Sell',
        time: bar.time,
        barIndex: i,
        price: bar.high,
        close: bar.close,
        fastMA: currFast,
        slowMA: currSlow,
      });
      if (openEntry) {
        const pnlPerUnit = round2(bar.close - openEntry.price);
        const returnPct =
          openEntry.price > 0 ? round2(((bar.close - openEntry.price) / openEntry.price) * 100) : 0;
        trades.push({
          id: tradeSeq++,
          entryTime: openEntry.time,
          entryPrice: openEntry.price,
          exitTime: bar.time,
          exitPrice: bar.close,
          returnPct,
          pnlPerUnit,
          barsHeld: i - openEntry.barIndex,
          isOpen: false,
        });
        openEntry = null;
      }
    }
  }

  let openPosition: MACrossoverTrade | null = null;
  if (openEntry && candles.length > 0) {
    const lastBar = candles[candles.length - 1];
    const pnlPerUnit = round2(lastBar.close - openEntry.price);
    const returnPct =
      openEntry.price > 0 ? round2(((lastBar.close - openEntry.price) / openEntry.price) * 100) : 0;
    openPosition = {
      id: tradeSeq++,
      entryTime: openEntry.time,
      entryPrice: openEntry.price,
      exitTime: null,
      exitPrice: lastBar.close,
      returnPct,
      pnlPerUnit,
      barsHeld: candles.length - 1 - openEntry.barIndex,
      isOpen: true,
    };
  }

  const closedTradesCount = trades.length;
  const winningTradesCount = trades.filter((t) => t.returnPct > 0).length;
  const winRatePct =
    closedTradesCount > 0 ? round2((winningTradesCount / closedTradesCount) * 100) : null;

  let equity = 1;
  trades.forEach((t) => {
    equity *= 1 + t.returnPct / 100;
  });
  const totalReturnPct = round2((equity - 1) * 100);
  const avgTradeReturnPct =
    closedTradesCount > 0
      ? round2(trades.reduce((acc, t) => acc + t.returnPct, 0) / closedTradesCount)
      : null;

  const lastIdx = candles.length - 1;
  return {
    config,
    fastMA,
    slowMA,
    signals,
    trades,
    closedTradesCount,
    winningTradesCount,
    winRatePct,
    totalReturnPct,
    avgTradeReturnPct,
    openPosition,
    latestSignal: signals.length > 0 ? signals[signals.length - 1] : null,
    latestFastMA: lastIdx >= 0 ? fastMA[lastIdx] : null,
    latestSlowMA: lastIdx >= 0 ? slowMA[lastIdx] : null,
  };
}

export function calcRSI(closes: number[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(closes.length).fill(null);
  if (closes.length <= period) return out;

  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff > 0) avgGain += diff;
    else avgLoss += Math.abs(diff);
  }
  avgGain /= period;
  avgLoss /= period;
  out[period] = avgLoss === 0 ? 100 : round2(100 - 100 / (1 + avgGain / avgLoss));

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = avgLoss === 0 ? 100 : round2(100 - 100 / (1 + avgGain / avgLoss));
  }
  return out;
}

export function calcMACD(closes: number[], fast = 12, slow = 26, signal = 9) {
  const emaFast = calcEMA(closes, fast);
  const emaSlow = calcEMA(closes, slow);
  const macdLine: (number | null)[] = closes.map((_, i) =>
    emaFast[i] !== null && emaSlow[i] !== null ? round2(emaFast[i]! - emaSlow[i]!) : null
  );

  const validMacd: number[] = [];
  const validIndices: number[] = [];
  macdLine.forEach((v, i) => {
    if (v !== null) {
      validMacd.push(v);
      validIndices.push(i);
    }
  });

  const signalCompact = calcEMA(validMacd, signal);
  const macdSignal: (number | null)[] = new Array(closes.length).fill(null);
  signalCompact.forEach((v, idx) => {
    macdSignal[validIndices[idx]] = v;
  });

  const macdHist: (number | null)[] = closes.map((_, i) =>
    macdLine[i] !== null && macdSignal[i] !== null ? round2(macdLine[i]! - macdSignal[i]!) : null
  );

  return { macdLine, macdSignal, macdHist };
}

export function calcATR(candles: OHLCVCandle[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(candles.length).fill(null);
  if (candles.length <= period) return out;
  const trs: number[] = [candles[0].high - candles[0].low];
  for (let i = 1; i < candles.length; i++) {
    const prevClose = candles[i - 1].close;
    const tr = Math.max(
      candles[i].high - candles[i].low,
      Math.abs(candles[i].high - prevClose),
      Math.abs(candles[i].low - prevClose)
    );
    trs.push(tr);
  }
  let atr = trs.slice(1, period + 1).reduce((a, b) => a + b, 0) / period;
  out[period] = round2(atr);
  for (let i = period + 1; i < candles.length; i++) {
    atr = (atr * (period - 1) + trs[i]) / period;
    out[i] = round2(atr);
  }
  return out;
}

export function calcADX(candles: OHLCVCandle[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(candles.length).fill(null);
  if (candles.length < period * 2 + 1) return out;

  const plusDM: number[] = [0];
  const minusDM: number[] = [0];
  const tr: number[] = [candles[0].high - candles[0].low];

  for (let i = 1; i < candles.length; i++) {
    const upMove = candles[i].high - candles[i - 1].high;
    const downMove = candles[i - 1].low - candles[i].low;
    plusDM.push(upMove > downMove && upMove > 0 ? upMove : 0);
    minusDM.push(downMove > upMove && downMove > 0 ? downMove : 0);
    tr.push(
      Math.max(
        candles[i].high - candles[i].low,
        Math.abs(candles[i].high - candles[i - 1].close),
        Math.abs(candles[i].low - candles[i - 1].close)
      )
    );
  }

  let smoothTR = tr.slice(1, period + 1).reduce((a, b) => a + b, 0);
  let smoothPlus = plusDM.slice(1, period + 1).reduce((a, b) => a + b, 0);
  let smoothMinus = minusDM.slice(1, period + 1).reduce((a, b) => a + b, 0);

  const dxValues: { index: number; dx: number }[] = [];
  for (let i = period; i < candles.length; i++) {
    if (i > period) {
      smoothTR = smoothTR - smoothTR / period + tr[i];
      smoothPlus = smoothPlus - smoothPlus / period + plusDM[i];
      smoothMinus = smoothMinus - smoothMinus / period + minusDM[i];
    }
    const plusDI = smoothTR === 0 ? 0 : (100 * smoothPlus) / smoothTR;
    const minusDI = smoothTR === 0 ? 0 : (100 * smoothMinus) / smoothTR;
    const denom = plusDI + minusDI;
    const dx = denom === 0 ? 0 : (100 * Math.abs(plusDI - minusDI)) / denom;
    dxValues.push({ index: i, dx });
  }

  if (dxValues.length >= period) {
    let adx = dxValues.slice(0, period).reduce((a, b) => a + b.dx, 0) / period;
    out[dxValues[period - 1].index] = round2(adx);
    for (let i = period; i < dxValues.length; i++) {
      adx = (adx * (period - 1) + dxValues[i].dx) / period;
      out[dxValues[i].index] = round2(adx);
    }
  }
  return out;
}

export function calcBollingerBands(closes: number[], period = 20, stdMult = 2) {
  const middle = calcSMA(closes, period);
  const upper: (number | null)[] = new Array(closes.length).fill(null);
  const lower: (number | null)[] = new Array(closes.length).fill(null);
  for (let i = period - 1; i < closes.length; i++) {
    const mean = middle[i]!;
    let variance = 0;
    for (let j = i - period + 1; j <= i; j++) {
      variance += (closes[j] - mean) ** 2;
    }
    const std = Math.sqrt(variance / period);
    upper[i] = round2(mean + stdMult * std);
    lower[i] = round2(mean - stdMult * std);
  }
  return { upper, middle, lower };
}

export function calcSupertrend(candles: OHLCVCandle[], period = 10, multiplier = 3) {
  const n = candles.length;
  const supertrend: (number | null)[] = new Array(n).fill(null);
  const dir: ('bullish' | 'bearish' | null)[] = new Array(n).fill(null);
  const direction: (-1 | 1 | null)[] = new Array(n).fill(null);

  if (n <= period) {
    return { supertrend, supertrendDir: dir, direction };
  }

  // Exact TradingView ta.atr(atrPeriod) (Wilder's RMA in full precision)
  const atrRaw: (number | null)[] = new Array(n).fill(null);
  const trs: number[] = [candles[0].high - candles[0].low];
  for (let i = 1; i < n; i++) {
    const prevClose = candles[i - 1].close;
    trs.push(
      Math.max(
        candles[i].high - candles[i].low,
        Math.abs(candles[i].high - prevClose),
        Math.abs(candles[i].low - prevClose)
      )
    );
  }
  let rma = trs.slice(1, period + 1).reduce((a, b) => a + b, 0) / period;
  atrRaw[period] = rma;
  for (let i = period + 1; i < n; i++) {
    rma = (rma * (period - 1) + trs[i]) / period;
    atrRaw[i] = rma;
  }

  // Exact TradingView ta.supertrend(factor, atrPeriod)
  let prevLowerBand = 0;
  let prevUpperBand = 0;
  let prevSuperTrend: number | null = null;

  for (let i = 1; i < n; i++) {
    const curAtr = atrRaw[i];
    if (curAtr === null) continue;

    const hl2 = (candles[i].high + candles[i].low) / 2;
    let upperBand = hl2 + multiplier * curAtr;
    let lowerBand = hl2 - multiplier * curAtr;
    const prevClose = candles[i - 1].close;

    if (prevSuperTrend !== null) {
      lowerBand =
        lowerBand > prevLowerBand || prevClose < prevLowerBand ? lowerBand : prevLowerBand;
      upperBand =
        upperBand < prevUpperBand || prevClose > prevUpperBand ? upperBand : prevUpperBand;
    }

    let curDir: -1 | 1;
    if (atrRaw[i - 1] === null || prevSuperTrend === null) {
      curDir = 1;
    } else if (prevSuperTrend === prevUpperBand) {
      curDir = candles[i].close > upperBand ? -1 : 1;
    } else {
      curDir = candles[i].close < lowerBand ? 1 : -1;
    }

    const stVal = curDir === -1 ? lowerBand : upperBand;
    direction[i] = curDir;
    dir[i] = curDir < 0 ? 'bullish' : 'bearish';
    supertrend[i] = round2(stVal);

    prevLowerBand = lowerBand;
    prevUpperBand = upperBand;
    prevSuperTrend = stVal;
  }

  return { supertrend, supertrendDir: dir, direction };
}

export function calcRollingVWAP(candles: OHLCVCandle[], window = 20): (number | null)[] {
  const out: (number | null)[] = new Array(candles.length).fill(null);
  for (let i = 0; i < candles.length; i++) {
    const start = Math.max(0, i - window + 1);
    let pv = 0;
    let vol = 0;
    for (let j = start; j <= i; j++) {
      const tp = (candles[j].high + candles[j].low + candles[j].close) / 3;
      pv += tp * candles[j].volume;
      vol += candles[j].volume;
    }
    out[i] = vol > 0 ? round2(pv / vol) : null;
  }
  return out;
}

export function detectSupportResistance(candles: OHLCVCandle[], atrVal: number): {
  supports: PriceLevel[];
  resistances: PriceLevel[];
  swingLow: number;
  swingHigh: number;
} {
  const recent = candles.slice(-90);
  const lastClose = candles[candles.length - 1].close;
  const tol = Math.max(atrVal * 0.7, lastClose * 0.01);

  const pivotLows: number[] = [];
  const pivotHighs: number[] = [];

  for (let i = 2; i < recent.length - 2; i++) {
    const c = recent[i];
    if (
      c.low <= recent[i - 1].low &&
      c.low <= recent[i - 2].low &&
      c.low <= recent[i + 1].low &&
      c.low <= recent[i + 2].low
    ) {
      pivotLows.push(c.low);
    }
    if (
      c.high >= recent[i - 1].high &&
      c.high >= recent[i - 2].high &&
      c.high >= recent[i + 1].high &&
      c.high >= recent[i + 2].high
    ) {
      pivotHighs.push(c.high);
    }
  }

  const cluster = (vals: number[], type: 'support' | 'resistance'): PriceLevel[] => {
    const buckets: { sum: number; count: number }[] = [];
    for (const v of vals) {
      const found = buckets.find((b) => Math.abs(b.sum / b.count - v) <= tol);
      if (found) {
        found.sum += v;
        found.count += 1;
      } else {
        buckets.push({ sum: v, count: 1 });
      }
    }
    return buckets
      .map((b) => ({
        type,
        price: round2(b.sum / b.count),
        touches: b.count,
        strength: (b.count >= 2 ? 'Major' : 'Moderate') as 'Major' | 'Moderate',
      }))
      .filter((lvl) => (type === 'support' ? lvl.price < lastClose * 1.005 : lvl.price > lastClose * 0.995))
      .sort((a, b) =>
        type === 'support' ? b.price - a.price : a.price - b.price
      )
      .slice(0, 3);
  };

  const last20 = candles.slice(-20);
  const swingLow = round2(Math.min(...last20.map((c) => c.low)));
  const swingHigh = round2(Math.max(...last20.map((c) => c.high)));

  const supports = cluster(pivotLows, 'support');
  if (supports.length === 0) {
    supports.push({ type: 'support', price: swingLow, touches: 1, strength: 'Moderate' });
  }
  const resistances = cluster(pivotHighs, 'resistance');
  if (resistances.length === 0) {
    resistances.push({ type: 'resistance', price: swingHigh, touches: 1, strength: 'Moderate' });
  }

  return { supports, resistances, swingLow, swingHigh };
}

/**
 * Deterministic TypeScript port of "Types of Candlesticks - Final Version" (Pine Script v6).
 * Evaluates every completed bar across Single, Double, and Triple candlestick patterns
 * without look-ahead bias, attaching volume & key-level context for TradeForge charts.
 */
export function detectCandlestickPatterns(
  candles: OHLCVCandle[],
  volSma20: (number | null)[],
  supports: PriceLevel[],
  resistances: PriceLevel[]
): DetectedCandlestickPattern[] {
  if (candles.length < 3) return [];
  const signals: DetectedCandlestickPattern[] = [];

  const isBullish = (o: number, c: number) => c > o;
  const isBearish = (o: number, c: number) => o > c;
  const bodySize = (o: number, c: number) => Math.abs(c - o);
  const candleSize = (h: number, l: number) => h - l;
  const upperWick = (h: number, o: number, c: number) => h - Math.max(o, c);
  const lowerWick = (l: number, o: number, c: number) => Math.min(o, c) - l;

  for (let i = 0; i < candles.length; i++) {
    const cur = candles[i];
    const body = bodySize(cur.open, cur.close);
    const range = candleSize(cur.high, cur.low);
    const uWick = upperWick(cur.high, cur.open, cur.close);
    const lWick = lowerWick(cur.low, cur.open, cur.close);
    const bull = isBullish(cur.open, cur.close);
    const bear = isBearish(cur.open, cur.close);

    const avgVol = volSma20[i];
    const volConfirmed = avgVol !== null && avgVol > 0 ? cur.volume / avgVol >= 1.3 : false;
    const nearSupport = supports.some((s) => Math.abs(cur.low - s.price) / cur.close < 0.02);
    const nearResistance = resistances.some((r) => Math.abs(cur.high - r.price) / cur.close < 0.02);

    // === Single Candle Patterns ===
    const marubozu = body > 0 && uWick <= 0.05 * body && lWick <= 0.05 * body;
    const doji = range > 0 && body <= 0.1 * range;
    const bullHammer = body > 0 && lWick > 2 * body && uWick < body && bull;
    const hangingMan = body > 0 && lWick > 2 * body && uWick < body && bear;
    const invHammer = body > 0 && uWick > 2 * body && lWick < body && bull;
    const shootingStar = body > 0 && uWick > 2 * body && lWick < body && bear;

    if (marubozu) {
      signals.push({
        inputKey: 'marubozu',
        name: bull ? 'Bullish Marubozu' : 'Bearish Marubozu',
        shortLabel: 'MaruB',
        category: 'Single',
        direction: bull ? 'bullish' : 'bearish',
        location: 'aboveBar',
        shape: 'arrowUp',
        time: cur.time,
        price: cur.close,
        contextNote: volConfirmed
          ? 'Full-body conviction candle with <=5% wicks and elevated volume.'
          : 'Full-body candle with <=5% upper and lower wicks.',
        nearKeyLevel: nearSupport || nearResistance,
        volumeConfirmed: volConfirmed,
      });
    }

    if (doji) {
      signals.push({
        inputKey: 'doji',
        name: 'Doji',
        shortLabel: 'Doji',
        category: 'Single',
        direction: 'neutral',
        location: 'aboveBar',
        shape: 'circle',
        time: cur.time,
        price: cur.close,
        contextNote: 'Indecision bar (body <= 10% of total range); wait for next bar confirmation.',
        nearKeyLevel: nearSupport || nearResistance,
        volumeConfirmed: volConfirmed,
      });
    }

    if (bullHammer) {
      signals.push({
        inputKey: 'hammer',
        name: 'Hammer',
        shortLabel: 'Hammer',
        category: 'Single',
        direction: 'bullish',
        location: 'belowBar',
        shape: 'arrowUp',
        time: cur.time,
        price: cur.close,
        contextNote: nearSupport
          ? 'Bullish lower-wick rejection (>2x body) right near support.'
          : 'Bullish hammer candle; verify prior pullback context.',
        nearKeyLevel: nearSupport,
        volumeConfirmed: volConfirmed,
      });
    }

    if (hangingMan) {
      signals.push({
        inputKey: 'hangingMan',
        name: 'Hanging Man',
        shortLabel: 'HangMan',
        category: 'Single',
        direction: 'bearish',
        location: 'aboveBar',
        shape: 'arrowDown',
        time: cur.time,
        price: cur.close,
        contextNote: nearResistance
          ? 'Bearish lower-wick warning near resistance; monitor downside follow-through.'
          : 'Bearish hanging-man structure; watch next completed candle.',
        nearKeyLevel: nearResistance,
        volumeConfirmed: volConfirmed,
      });
    }

    if (invHammer) {
      signals.push({
        inputKey: 'invHammer',
        name: 'Inverted Hammer',
        shortLabel: 'InvHam',
        category: 'Single',
        direction: 'bullish',
        location: 'belowBar',
        shape: 'arrowUp',
        time: cur.time,
        price: cur.close,
        contextNote: nearSupport
          ? 'Bullish inverted hammer (>2x upper wick) forming near support.'
          : 'Bullish inverted hammer; requires confirmation on subsequent bar.',
        nearKeyLevel: nearSupport,
        volumeConfirmed: volConfirmed,
      });
    }

    if (shootingStar) {
      signals.push({
        inputKey: 'shootingStar',
        name: 'Shooting Star',
        shortLabel: 'ShootnStar',
        category: 'Single',
        direction: 'bearish',
        location: 'aboveBar',
        shape: 'arrowDown',
        time: cur.time,
        price: cur.close,
        contextNote: nearResistance
          ? 'Bearish upper-wick rejection (>2x body) near overhead resistance.'
          : 'Bearish shooting star rejecting intraday highs.',
        nearKeyLevel: nearResistance,
        volumeConfirmed: volConfirmed,
      });
    }

    // === Double Candle Patterns ===
    if (i >= 1) {
      const prev = candles[i - 1];
      const bullEngulfing =
        bull &&
        isBearish(prev.open, prev.close) &&
        cur.close > prev.open &&
        cur.open < prev.close;
      const bearEngulfing =
        bear &&
        isBullish(prev.open, prev.close) &&
        cur.open > prev.close &&
        cur.close < prev.open;
      const bullHarami =
        bull &&
        isBearish(prev.open, prev.close) &&
        cur.open > prev.close &&
        cur.close < prev.open;
      const bearHarami =
        bear &&
        isBullish(prev.open, prev.close) &&
        cur.open < prev.close &&
        cur.close > prev.open;

      if (bullEngulfing) {
        signals.push({
          inputKey: 'engulfing',
          name: 'Bullish Engulfing',
          shortLabel: 'BullEngulf',
          category: 'Double',
          direction: 'bullish',
          location: 'belowBar',
          shape: 'arrowUp',
          time: cur.time,
          price: cur.close,
          contextNote: nearSupport
            ? 'Two-bar bullish engulfing near support zone.'
            : 'Bullish body fully engulfed prior bearish candle.',
          nearKeyLevel: nearSupport,
          volumeConfirmed: volConfirmed,
        });
      }

      if (bearEngulfing) {
        signals.push({
          inputKey: 'engulfing',
          name: 'Bearish Engulfing',
          shortLabel: 'BearEngulf',
          category: 'Double',
          direction: 'bearish',
          location: 'aboveBar',
          shape: 'arrowDown',
          time: cur.time,
          price: cur.close,
          contextNote: nearResistance
            ? 'Two-bar bearish engulfing near overhead resistance.'
            : 'Bearish body fully engulfed prior bullish candle.',
          nearKeyLevel: nearResistance,
          volumeConfirmed: volConfirmed,
        });
      }

      if (bullHarami) {
        signals.push({
          inputKey: 'harami',
          name: 'Bullish Harami',
          shortLabel: 'BullHarami',
          category: 'Double',
          direction: 'bullish',
          location: 'belowBar',
          shape: 'arrowUp',
          time: cur.time,
          price: cur.close,
          contextNote: 'Bullish inside-body harami pausing prior bearish selling pressure.',
          nearKeyLevel: nearSupport,
          volumeConfirmed: volConfirmed,
        });
      }

      if (bearHarami) {
        signals.push({
          inputKey: 'harami',
          name: 'Bearish Harami',
          shortLabel: 'BearHarami',
          category: 'Double',
          direction: 'bearish',
          location: 'aboveBar',
          shape: 'arrowDown',
          time: cur.time,
          price: cur.close,
          contextNote: 'Bearish inside-body harami signaling momentum stall.',
          nearKeyLevel: nearResistance,
          volumeConfirmed: volConfirmed,
        });
      }
    }

    // === Three Candle Patterns ===
    if (i >= 2) {
      const prev1 = candles[i - 1];
      const prev2 = candles[i - 2];
      const prev2Body = bodySize(prev2.open, prev2.close);
      const prev1Body = bodySize(prev1.open, prev1.close);

      const morningStar =
        isBearish(prev2.open, prev2.close) &&
        prev1Body < 0.5 * prev2Body &&
        bull &&
        cur.close > (prev2.open + prev2.close) / 2;

      const eveningStar =
        isBullish(prev2.open, prev2.close) &&
        prev1Body < 0.5 * prev2Body &&
        bear &&
        cur.close < (prev2.open + prev2.close) / 2;

      if (morningStar) {
        signals.push({
          inputKey: 'morningStar',
          name: 'Morning Star',
          shortLabel: 'M-Star',
          category: 'Triple',
          direction: 'bullish',
          location: 'belowBar',
          shape: 'arrowUp',
          time: cur.time,
          price: cur.close,
          contextNote: 'Three-candle bullish reversal closing above midpoint of initial bearish bar.',
          nearKeyLevel: nearSupport,
          volumeConfirmed: volConfirmed,
        });
      }

      if (eveningStar) {
        signals.push({
          inputKey: 'eveningStar',
          name: 'Evening Star',
          shortLabel: 'E-Star',
          category: 'Triple',
          direction: 'bearish',
          location: 'aboveBar',
          shape: 'arrowDown',
          time: cur.time,
          price: cur.close,
          contextNote: 'Three-candle bearish reversal closing below midpoint of initial bullish bar.',
          nearKeyLevel: nearResistance,
          volumeConfirmed: volConfirmed,
        });
      }
    }
  }

  return signals;
}

interface SwingPivot {
  idx: number;
  time: number;
  price: number;
}

function findSwingPivots(candles: OHLCVCandle[], window = 3): {
  highs: SwingPivot[];
  lows: SwingPivot[];
} {
  const highs: SwingPivot[] = [];
  const lows: SwingPivot[] = [];
  for (let i = window; i < candles.length - window; i++) {
    let isHigh = true;
    let isLow = true;
    const h = candles[i].high;
    const l = candles[i].low;
    for (let k = 1; k <= window; k++) {
      if (candles[i - k].high >= h || candles[i + k].high > h) isHigh = false;
      if (candles[i - k].low <= l || candles[i + k].low < l) isLow = false;
    }
    if (isHigh) highs.push({ idx: i, time: candles[i].time, price: h });
    if (isLow) lows.push({ idx: i, time: candles[i].time, price: l });
  }
  return { highs, lows };
}

function linearSlopePctPerBar(points: SwingPivot[], refPrice: number): number {
  if (points.length < 2 || refPrice <= 0) return 0;
  const n = points.length;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (const p of points) {
    sumX += p.idx;
    sumY += p.price;
    sumXY += p.idx * p.price;
    sumXX += p.idx * p.idx;
  }
  const denom = n * sumXX - sumX * sumX;
  if (Math.abs(denom) < 1e-6) return 0;
  const slope = (n * sumXY - sumX * sumY) / denom;
  return (slope / refPrice) * 100;
}

export function detectChartPatterns(
  symbol: string,
  timeframe: Timeframe,
  candles: OHLCVCandle[],
  atrVal: number,
  rvol: number,
  bbWidthPct: number | null
): DetectedChartPattern[] {
  if (candles.length < 40) return [];
  const patterns: DetectedChartPattern[] = [];
  const last = candles[candles.length - 1];
  const prev20 = candles.slice(-21, -1);
  const prev20High = Math.max(...prev20.map((c) => c.high));
  const prev20Low = Math.min(...prev20.map((c) => c.low));
  const range20Pct = ((prev20High - prev20Low) / last.close) * 100;

  // 1. Resistance Breakout
  if (last.close > prev20High) {
    const volConf = rvol >= 1.35;
    patterns.push({
      id: `${symbol}-res-bo-${timeframe}`,
      symbol,
      patternType: 'Resistance Breakout',
      direction: 'bullish',
      timeframe,
      status: volConf ? 'Confirmed' : 'Potential',
      startTime: prev20[0].time,
      detectedTime: last.time,
      confirmedTime: volConf ? last.time : null,
      breakoutLevel: round2(prev20High),
      invalidationLevel: round2(prev20High - atrVal * 1.1),
      qualityScore: Math.min(96, Math.round(72 + (volConf ? 16 : 4) + (range20Pct < 10 ? 6 : 0))),
      volumeConfirmed: volConf,
      explanation: `Completed candle closed at ₹${last.close.toFixed(2)}, above the 20-bar resistance ceiling of ₹${prev20High.toFixed(2)} with ${rvol.toFixed(2)}x relative volume.`,
    });
  }

  // 2. Support Breakdown
  if (last.close < prev20Low) {
    const volConf = rvol >= 1.3;
    patterns.push({
      id: `${symbol}-sup-bd-${timeframe}`,
      symbol,
      patternType: 'Support Breakdown',
      direction: 'bearish',
      timeframe,
      status: volConf ? 'Confirmed' : 'Potential',
      startTime: prev20[0].time,
      detectedTime: last.time,
      confirmedTime: volConf ? last.time : null,
      breakoutLevel: round2(prev20Low),
      invalidationLevel: round2(prev20Low + atrVal * 1.1),
      qualityScore: Math.min(92, Math.round(70 + (volConf ? 15 : 5))),
      volumeConfirmed: volConf,
      explanation: `Completed candle closed below 20-bar support floor ₹${prev20Low.toFixed(2)} at ₹${last.close.toFixed(2)}.`,
    });
  }

  // 3. Rectangle Consolidation / Volatility Squeeze
  if (range20Pct <= 7.5 || (bbWidthPct !== null && bbWidthPct <= 6.5)) {
    patterns.push({
      id: `${symbol}-rect-${timeframe}`,
      symbol,
      patternType: 'Rectangle Consolidation',
      direction: 'neutral',
      timeframe,
      status: 'Forming',
      startTime: prev20[0].time,
      detectedTime: last.time,
      confirmedTime: null,
      breakoutLevel: round2(prev20High),
      invalidationLevel: round2(prev20Low),
      qualityScore: Math.min(90, Math.round(82 - range20Pct * 1.4)),
      volumeConfirmed: false,
      explanation: `Tight 20-bar trading range (${range20Pct.toFixed(1)}% width) between ₹${prev20Low.toFixed(2)} and ₹${prev20High.toFixed(2)}; monitor breakout direction.`,
    });
  }

  // 4. Double Bottom & Double Top over last 45 candles using ATR tolerance
  const recent45 = candles.slice(-45);
  const firstHalf = recent45.slice(0, 22);
  const secondHalf = recent45.slice(22);
  const low1 = Math.min(...firstHalf.map((c) => c.low));
  const low2 = Math.min(...secondHalf.map((c) => c.low));
  const midNeckline = Math.max(...recent45.slice(12, 34).map((c) => c.high));
  if (
    Math.abs(low1 - low2) <= atrVal * 0.85 &&
    midNeckline > Math.max(low1, low2) * 1.03 &&
    last.close > Math.min(low1, low2) * 1.02
  ) {
    const confirmed = last.close > midNeckline;
    patterns.push({
      id: `${symbol}-db-${timeframe}`,
      symbol,
      patternType: 'Double Bottom',
      direction: 'bullish',
      timeframe,
      status: confirmed ? 'Confirmed' : 'Potential',
      startTime: recent45[0].time,
      detectedTime: last.time,
      confirmedTime: confirmed ? last.time : null,
      breakoutLevel: round2(midNeckline),
      invalidationLevel: round2(Math.min(low1, low2) - atrVal * 0.5),
      qualityScore: confirmed ? 86 : 72,
      volumeConfirmed: rvol >= 1.25,
      explanation: `Two troughs aligned within ATR tolerance near ₹${((low1 + low2) / 2).toFixed(2)} with neckline resistance at ₹${midNeckline.toFixed(2)}.`,
    });
  }

  const high1 = Math.max(...firstHalf.map((c) => c.high));
  const high2 = Math.max(...secondHalf.map((c) => c.high));
  const midValley = Math.min(...recent45.slice(12, 34).map((c) => c.low));
  if (
    Math.abs(high1 - high2) <= atrVal * 0.85 &&
    midValley < Math.min(high1, high2) * 0.97 &&
    last.close < Math.max(high1, high2) * 0.985
  ) {
    const confirmed = last.close < midValley;
    patterns.push({
      id: `${symbol}-dt-${timeframe}`,
      symbol,
      patternType: 'Double Top',
      direction: 'bearish',
      timeframe,
      status: confirmed ? 'Confirmed' : 'Potential',
      startTime: recent45[0].time,
      detectedTime: last.time,
      confirmedTime: confirmed ? last.time : null,
      breakoutLevel: round2(midValley),
      invalidationLevel: round2(Math.max(high1, high2) + atrVal * 0.5),
      qualityScore: confirmed ? 84 : 70,
      volumeConfirmed: rvol >= 1.25,
      explanation: `Two swing peaks aligned near ₹${((high1 + high2) / 2).toFixed(2)} with neckline support at ₹${midValley.toFixed(2)}.`,
    });
  }

  // === Phase 4 Swing-Peak Geometric Chart Pattern Suite (last 75 bars) ===
  const geoSlice = candles.slice(-75);
  const { highs: swingHighs, lows: swingLows } = findSwingPivots(geoSlice, 3);

  // 5. Head & Shoulders (3 recent peaks: center head higher than both symmetric shoulders)
  if (swingHighs.length >= 3) {
    const [ls, head, rs] = swingHighs.slice(-3);
    const shoulderDiff = Math.abs(ls.price - rs.price);
    const headProminence = head.price - Math.max(ls.price, rs.price);
    if (
      headProminence >= atrVal * 0.6 &&
      shoulderDiff <= atrVal * 1.15 &&
      head.idx - ls.idx >= 4 &&
      rs.idx - head.idx >= 4
    ) {
      const trough1 = Math.min(...geoSlice.slice(ls.idx, head.idx + 1).map((c) => c.low));
      const trough2 = Math.min(...geoSlice.slice(head.idx, rs.idx + 1).map((c) => c.low));
      const neckline = round2((trough1 + trough2) / 2);
      const confirmed = last.close < neckline;
      patterns.push({
        id: `${symbol}-hs-${timeframe}`,
        symbol,
        patternType: 'Head & Shoulders',
        direction: 'bearish',
        timeframe,
        status: confirmed ? 'Confirmed' : 'Forming',
        startTime: ls.time,
        detectedTime: last.time,
        confirmedTime: confirmed ? last.time : null,
        breakoutLevel: neckline,
        invalidationLevel: round2(rs.price + atrVal * 0.5),
        qualityScore: confirmed ? 88 : 74,
        volumeConfirmed: rvol >= 1.2,
        explanation: `Swing-peak Head & Shoulders with head at ₹${head.price.toFixed(2)}, symmetric shoulders near ₹${((ls.price + rs.price) / 2).toFixed(2)}, and neckline support at ₹${neckline.toFixed(2)}.`,
      });
    }
  }

  // 6. Inverse Head & Shoulders (3 recent troughs: center head lower than both symmetric shoulders)
  if (swingLows.length >= 3) {
    const [ls, head, rs] = swingLows.slice(-3);
    const shoulderDiff = Math.abs(ls.price - rs.price);
    const headDepth = Math.min(ls.price, rs.price) - head.price;
    if (
      headDepth >= atrVal * 0.6 &&
      shoulderDiff <= atrVal * 1.15 &&
      head.idx - ls.idx >= 4 &&
      rs.idx - head.idx >= 4
    ) {
      const peak1 = Math.max(...geoSlice.slice(ls.idx, head.idx + 1).map((c) => c.high));
      const peak2 = Math.max(...geoSlice.slice(head.idx, rs.idx + 1).map((c) => c.high));
      const neckline = round2((peak1 + peak2) / 2);
      const confirmed = last.close > neckline;
      patterns.push({
        id: `${symbol}-ihs-${timeframe}`,
        symbol,
        patternType: 'Inverse Head & Shoulders',
        direction: 'bullish',
        timeframe,
        status: confirmed ? 'Confirmed' : 'Forming',
        startTime: ls.time,
        detectedTime: last.time,
        confirmedTime: confirmed ? last.time : null,
        breakoutLevel: neckline,
        invalidationLevel: round2(rs.price - atrVal * 0.5),
        qualityScore: confirmed ? 89 : 75,
        volumeConfirmed: rvol >= 1.25,
        explanation: `Bullish Inverse Head & Shoulders troughing at ₹${head.price.toFixed(2)} with shoulders near ₹${((ls.price + rs.price) / 2).toFixed(2)} and neckline breakout at ₹${neckline.toFixed(2)}.`,
      });
    }
  }

  // 7. Cup & Handle (rounded U-base over 50–65 bars + shallow handle pullback in upper third)
  if (geoSlice.length >= 55) {
    const cupRegion = geoSlice.slice(0, -10);
    const handleRegion = geoSlice.slice(-10);
    const leftRim = Math.max(...cupRegion.slice(0, 14).map((c) => c.high));
    const rightRim = Math.max(...cupRegion.slice(-14).map((c) => c.high));
    const cupBottom = Math.min(...cupRegion.slice(10, -10).map((c) => c.low));
    const rimAvg = (leftRim + rightRim) / 2;
    const cupDepthPct = ((rimAvg - cupBottom) / rimAvg) * 100;
    const handleLow = Math.min(...handleRegion.map((c) => c.low));
    const handleDepthPct = ((rimAvg - handleLow) / rimAvg) * 100;

    if (
      Math.abs(leftRim - rightRim) <= atrVal * 1.4 &&
      cupDepthPct >= 7 &&
      cupDepthPct <= 35 &&
      handleDepthPct >= 1.5 &&
      handleDepthPct <= cupDepthPct * 0.45 &&
      last.close >= handleLow
    ) {
      const confirmed = last.close > rimAvg;
      patterns.push({
        id: `${symbol}-ch-${timeframe}`,
        symbol,
        patternType: 'Cup & Handle',
        direction: 'bullish',
        timeframe,
        status: confirmed ? 'Confirmed' : 'Potential',
        startTime: cupRegion[0].time,
        detectedTime: last.time,
        confirmedTime: confirmed ? last.time : null,
        breakoutLevel: round2(rimAvg),
        invalidationLevel: round2(handleLow - atrVal * 0.4),
        qualityScore: confirmed ? 91 : 78,
        volumeConfirmed: rvol >= 1.3,
        explanation: `Rounded ${cupDepthPct.toFixed(1)}% cup base (bottom ₹${cupBottom.toFixed(2)}) followed by a shallow ${handleDepthPct.toFixed(1)}% handle pullback; breakout pivot at ₹${rimAvg.toFixed(2)}.`,
      });
    }
  }

  // 8. Triangles & Wedges via upper/lower swing-pivot trendline slope geometry
  if (swingHighs.length >= 2 && swingLows.length >= 2) {
    const recentH = swingHighs.slice(-3);
    const recentL = swingLows.slice(-3);
    const highSlope = linearSlopePctPerBar(recentH, last.close);
    const lowSlope = linearSlopePctPerBar(recentL, last.close);
    const flatThreshold = 0.06;
    const trendThreshold = 0.09;

    const latestHigh = recentH[recentH.length - 1].price;
    const latestLow = recentL[recentL.length - 1].price;
    const earliestSpread =
      Math.max(...recentH.map((p) => p.price)) - Math.min(...recentL.map((p) => p.price));
    const latestSpread = Math.max(0.01, latestHigh - latestLow);
    const isConverging = latestSpread < earliestSpread * 0.92;

    if (Math.abs(highSlope) <= flatThreshold && lowSlope >= trendThreshold) {
      // Ascending Triangle
      const confirmed = last.close > latestHigh;
      patterns.push({
        id: `${symbol}-asc-tri-${timeframe}`,
        symbol,
        patternType: 'Ascending Triangle',
        direction: 'bullish',
        timeframe,
        status: confirmed ? 'Confirmed' : 'Forming',
        startTime: Math.min(recentH[0].time, recentL[0].time),
        detectedTime: last.time,
        confirmedTime: confirmed ? last.time : null,
        breakoutLevel: round2(latestHigh),
        invalidationLevel: round2(latestLow - atrVal * 0.5),
        qualityScore: confirmed ? 88 : 76,
        volumeConfirmed: rvol >= 1.3,
        explanation: `Flat resistance near ₹${latestHigh.toFixed(2)} paired with steadily rising swing lows (+${lowSlope.toFixed(2)}%/bar) compressing toward bullish breakout.`,
      });
    } else if (highSlope <= -trendThreshold && Math.abs(lowSlope) <= flatThreshold) {
      // Descending Triangle
      const confirmed = last.close < latestLow;
      patterns.push({
        id: `${symbol}-desc-tri-${timeframe}`,
        symbol,
        patternType: 'Descending Triangle',
        direction: 'bearish',
        timeframe,
        status: confirmed ? 'Confirmed' : 'Forming',
        startTime: Math.min(recentH[0].time, recentL[0].time),
        detectedTime: last.time,
        confirmedTime: confirmed ? last.time : null,
        breakoutLevel: round2(latestLow),
        invalidationLevel: round2(latestHigh + atrVal * 0.5),
        qualityScore: confirmed ? 86 : 74,
        volumeConfirmed: rvol >= 1.25,
        explanation: `Flat support near ₹${latestLow.toFixed(2)} with lower swing highs (${highSlope.toFixed(2)}%/bar) signaling overhead supply pressure.`,
      });
    } else if (highSlope <= -trendThreshold && lowSlope >= trendThreshold && isConverging) {
      // Symmetrical Triangle
      const brokeUp = last.close > latestHigh;
      const brokeDown = last.close < latestLow;
      patterns.push({
        id: `${symbol}-sym-tri-${timeframe}`,
        symbol,
        patternType: 'Symmetrical Triangle',
        direction: brokeUp ? 'bullish' : brokeDown ? 'bearish' : 'neutral',
        timeframe,
        status: brokeUp || brokeDown ? 'Confirmed' : 'Forming',
        startTime: Math.min(recentH[0].time, recentL[0].time),
        detectedTime: last.time,
        confirmedTime: brokeUp || brokeDown ? last.time : null,
        breakoutLevel: round2(brokeDown ? latestLow : latestHigh),
        invalidationLevel: round2(brokeDown ? latestHigh : latestLow),
        qualityScore: brokeUp || brokeDown ? 85 : 73,
        volumeConfirmed: rvol >= 1.25,
        explanation: `Converging lower highs (${highSlope.toFixed(2)}%/bar) and higher lows (+${lowSlope.toFixed(2)}%/bar) coiling between ₹${latestLow.toFixed(2)} and ₹${latestHigh.toFixed(2)}.`,
      });
    } else if (
      highSlope >= trendThreshold &&
      lowSlope >= trendThreshold &&
      lowSlope > highSlope * 1.15 &&
      isConverging
    ) {
      // Rising Wedge (bearish exhaustion)
      const confirmed = last.close < latestLow;
      patterns.push({
        id: `${symbol}-ris-wdg-${timeframe}`,
        symbol,
        patternType: 'Rising Wedge',
        direction: 'bearish',
        timeframe,
        status: confirmed ? 'Confirmed' : 'Forming',
        startTime: Math.min(recentH[0].time, recentL[0].time),
        detectedTime: last.time,
        confirmedTime: confirmed ? last.time : null,
        breakoutLevel: round2(latestLow),
        invalidationLevel: round2(latestHigh + atrVal * 0.5),
        qualityScore: confirmed ? 84 : 72,
        volumeConfirmed: rvol >= 1.2,
        explanation: `Upward-sloping converging wedge where support (+${lowSlope.toFixed(2)}%/bar) climbs steeper than resistance (+${highSlope.toFixed(2)}%/bar); watch ₹${latestLow.toFixed(2)} breakdown.`,
      });
    } else if (
      highSlope <= -trendThreshold &&
      lowSlope <= -trendThreshold &&
      highSlope < lowSlope * 1.15 &&
      isConverging
    ) {
      // Falling Wedge (bullish reversal)
      const confirmed = last.close > latestHigh;
      patterns.push({
        id: `${symbol}-fal-wdg-${timeframe}`,
        symbol,
        patternType: 'Falling Wedge',
        direction: 'bullish',
        timeframe,
        status: confirmed ? 'Confirmed' : 'Forming',
        startTime: Math.min(recentH[0].time, recentL[0].time),
        detectedTime: last.time,
        confirmedTime: confirmed ? last.time : null,
        breakoutLevel: round2(latestHigh),
        invalidationLevel: round2(latestLow - atrVal * 0.5),
        qualityScore: confirmed ? 87 : 75,
        volumeConfirmed: rvol >= 1.25,
        explanation: `Downward-sloping converging wedge losing downside momentum; upside breakout trigger sits above ₹${latestHigh.toFixed(2)}.`,
      });
    }
  }

  return patterns.sort((a, b) => b.qualityScore - a.qualityScore).slice(0, 4);
}

export function computeTechnicalSnapshot(
  symbol: string,
  timeframe: Timeframe,
  candles: OHLCVCandle[]
): TechnicalSnapshot {
  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume);
  const lastIdx = candles.length - 1;
  const last = candles[lastIdx];
  const prev = candles[Math.max(0, lastIdx - 1)];

  const sma20 = calcSMA(closes, 20);
  const sma50 = calcSMA(closes, 50);
  const sma200 = calcSMA(closes, 200);
  const ema9 = calcEMA(closes, 9);
  const ema20 = calcEMA(closes, 20);
  const ema50 = calcEMA(closes, 50);
  const ema200 = calcEMA(closes, 200);
  const rsi14 = calcRSI(closes, 14);
  const { macdLine, macdSignal, macdHist } = calcMACD(closes, 12, 26, 9);
  const atr14 = calcATR(candles, 14);
  const adx14 = calcADX(candles, 14);
  const bb = calcBollingerBands(closes, 20, 2);
  const st = calcSupertrend(candles, 10, 3);
  const vwap = calcRollingVWAP(candles, 20);
  const volSma20 = calcSMA(volumes, 20);

  const curEma20 = ema20[lastIdx];
  const curEma50 = ema50[lastIdx];
  const curEma200 = ema200[lastIdx];
  const curRsi = rsi14[lastIdx];
  const curMacdHist = macdHist[lastIdx];
  const curAtr = atr14[lastIdx] ?? round2(last.close * 0.02);
  const curAdx = adx14[lastIdx];
  const curAvgVol = volSma20[lastIdx] ?? last.volume;
  const rvol = curAvgVol > 0 ? round2(last.volume / curAvgVol) : 1;

  const bbUpper = bb.upper[lastIdx];
  const bbMiddle = bb.middle[lastIdx];
  const bbLower = bb.lower[lastIdx];
  const bbWidthPct =
    bbUpper !== null && bbLower !== null && bbMiddle && bbMiddle > 0
      ? round2(((bbUpper - bbLower) / bbMiddle) * 100)
      : null;

  const supertrendDir = st.supertrendDir[lastIdx] ?? 'bullish';
  const high52w = round2(Math.max(...candles.slice(-252).map((c) => c.high)));
  const low52w = round2(Math.min(...candles.slice(-252).map((c) => c.low)));
  const distFrom52wHighPct = round2(((last.close - high52w) / high52w) * 100);

  const trendDirection: TechnicalSnapshot['trendDirection'] =
    curEma50 !== null && curEma200 !== null
      ? last.close > curEma50 && curEma50 > curEma200
        ? 'Bullish'
        : last.close < curEma50 && curEma50 < curEma200
          ? 'Bearish'
          : 'Sideways'
      : curEma20 !== null && last.close > curEma20
        ? 'Bullish'
        : 'Sideways';

  const momentumStatus: TechnicalSnapshot['momentumStatus'] =
    curRsi === null
      ? 'Neutral'
      : curRsi >= 72
        ? 'Overbought'
        : curRsi >= 58
          ? 'Strong'
          : curRsi >= 50
            ? 'Constructive'
            : curRsi <= 32
              ? 'Oversold'
              : curRsi <= 45
                ? 'Weak'
                : 'Neutral';

  const volumeStatus: TechnicalSnapshot['volumeStatus'] =
    rvol >= 1.6
      ? 'High Expansion'
      : rvol >= 1.2
        ? 'Above Average'
        : rvol >= 0.75
          ? 'Normal'
          : 'Dry';

  const { supports, resistances, swingLow, swingHigh } = detectSupportResistance(candles, curAtr);
  const chartPatterns = detectChartPatterns(symbol, timeframe, candles, curAtr, rvol, bbWidthPct);
  const candlestickSignals = detectCandlestickPatterns(candles, volSma20, supports, resistances);
  const candlestickPatterns = [...candlestickSignals].reverse().slice(0, 6);

  const observations: TechnicalObservation[] = [];
  if (curEma50 !== null) {
    observations.push({
      bias: last.close > curEma50 ? 'bullish' : 'bearish',
      label: last.close > curEma50 ? 'Above EMA 50' : 'Below EMA 50',
      detail: `Price ₹${last.close.toFixed(2)} is ${last.close > curEma50 ? 'above' : 'below'} medium-term EMA 50 (₹${curEma50.toFixed(2)}).`,
    });
  }
  if (curEma50 !== null && curEma200 !== null) {
    observations.push({
      bias: curEma50 > curEma200 ? 'bullish' : 'bearish',
      label: curEma50 > curEma200 ? 'Bullish MA Alignment' : 'Bearish MA Alignment',
      detail: `EMA 50 (₹${curEma50.toFixed(2)}) sits ${curEma50 > curEma200 ? 'above' : 'below'} EMA 200 (₹${curEma200.toFixed(2)}).`,
    });
  }
  if (curRsi !== null) {
    observations.push({
      bias: curRsi >= 55 && curRsi <= 72 ? 'bullish' : curRsi < 40 || curRsi > 75 ? 'bearish' : 'neutral',
      label: `RSI(14) at ${curRsi.toFixed(1)}`,
      detail:
        curRsi > 72
          ? 'Momentum is extended into overbought territory; watch for pullback risk.'
          : curRsi < 35
            ? 'Oversold momentum zone; requires reversal confirmation.'
            : curRsi >= 55
              ? 'Constructive bullish momentum zone without extreme exhaustion.'
              : 'Neutral-to-soft momentum reading.',
    });
  }
  if (curMacdHist !== null) {
    observations.push({
      bias: curMacdHist > 0 ? 'bullish' : 'bearish',
      label: curMacdHist > 0 ? 'Positive MACD Histogram' : 'Negative MACD Histogram',
      detail: `MACD histogram at ${curMacdHist.toFixed(2)} signals ${curMacdHist > 0 ? 'upward' : 'downward'} momentum impulse.`,
    });
  }
  observations.push({
    bias: rvol >= 1.35 ? 'bullish' : 'neutral',
    label: `Relative Volume ${rvol.toFixed(2)}x`,
    detail:
      rvol >= 1.35
        ? 'Elevated participation compared to 20-bar average volume.'
        : 'Participation remains within normal 20-bar average range.',
  });
  observations.push({
    bias: supertrendDir,
    label: `Supertrend ${supertrendDir === 'bullish' ? 'Bullish' : 'Bearish'}`,
    detail: `Supertrend (10, 3) trailing reference sits at ₹${(st.supertrend[lastIdx] ?? last.close).toFixed(2)}.`,
  });

  const bullCount = observations.filter((o) => o.bias === 'bullish').length;
  const bearCount = observations.filter((o) => o.bias === 'bearish').length;
  const hasConflict = bullCount > 0 && bearCount > 0;

  return {
    symbol,
    timeframe,
    close: last.close,
    prevClose: prev.close,
    open: last.open,
    high: last.high,
    low: last.low,
    change: round2(last.close - prev.close),
    changePct: prev.close > 0 ? round2(((last.close - prev.close) / prev.close) * 100) : 0,
    volume: last.volume,
    avgVolume20: Math.round(curAvgVol),
    rvol,
    sma20: sma20[lastIdx],
    sma50: sma50[lastIdx],
    sma200: sma200[lastIdx],
    ema9: ema9[lastIdx],
    ema20: curEma20,
    ema50: curEma50,
    ema200: curEma200,
    rsi14: curRsi,
    macdLine: macdLine[lastIdx],
    macdSignal: macdSignal[lastIdx],
    macdHist: curMacdHist,
    adx14: curAdx,
    atr14: curAtr,
    bbUpper,
    bbMiddle,
    bbLower,
    bbWidthPct,
    supertrend: st.supertrend[lastIdx],
    supertrendDir,
    vwap: vwap[lastIdx],
    high52w,
    low52w,
    distFrom52wHighPct,
    trendDirection,
    momentumStatus,
    volumeStatus,
    supportLevels: supports,
    resistanceLevels: resistances,
    swingLow,
    swingHigh,
    chartPatterns,
    candlestickPatterns,
    candlestickSignals,
    observations,
    hasConflict,
    series: {
      sma20,
      sma50,
      sma200,
      ema9,
      ema20,
      ema50,
      ema200,
      rsi14,
      macdLine,
      macdSignal,
      macdHist,
      atr14,
      adx14,
      bbUpper: bb.upper,
      bbMiddle: bb.middle,
      bbLower: bb.lower,
      supertrend: st.supertrend,
      supertrendDir: st.supertrendDir,
      vwap,
      volSma20,
    },
    candles,
  };
}
