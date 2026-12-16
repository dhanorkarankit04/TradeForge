import { OHLCVCandle, Timeframe } from '../types/tradeforge';

export type DrawingToolId =
  | 'cursor'
  | 'support'
  | 'resistance'
  | 'trendline'
  | 'channel'
  | 'zone'
  | 'fib'
  | 'longPosition'
  | 'shortPosition'
  | 'forecast'
  | 'barsPattern'
  | 'ghostFeed'
  | 'anchoredVwap'
  | 'fixedVolumeProfile'
  | 'anchoredVolumeProfile'
  | 'priceRange'
  | 'dateRange'
  | 'measure';

export type DrawingKind = Exclude<DrawingToolId, 'cursor'>;

export interface ChartAnchorPoint {
  time: number | null; // Unix seconds matching a candle bar if within data range
  logical: number; // Logical bar index (supports projection into future right margin)
  price: number;
}

export interface ChartDrawing {
  id: string;
  kind: DrawingKind;
  source: 'manual' | 'auto';
  label: string;
  color: string;
  visible: boolean;
  hideText?: boolean;
  extendRight?: boolean;
  points: ChartAnchorPoint[];
  meta?: {
    touches?: number;
    direction?: 'Ascending' | 'Descending' | 'Horizontal';
    slopePctPerBar?: number;
    accountSize?: number;
    riskPct?: number;
  };
}

export interface AutoDrawingConfig {
  autoSR: boolean;
  autoChannel: boolean;
  autoTrendlines: boolean;
  autoFib: boolean;
  lookback: 60 | 120 | 200;
}

export const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1] as const;

export const DRAWING_PALETTE = [
  '#6C63B5', // Primary Indigo/Lavender
  '#16A34A', // Bullish Green
  '#DC2626', // Bearish Red
  '#D97706', // Amber
  '#0EA5E9', // Sky Blue
  '#A855F7', // Purple
] as const;

export function defaultColorForTool(kind: DrawingKind): string {
  switch (kind) {
    case 'support':
      return '#16A34A';
    case 'resistance':
      return '#DC2626';
    case 'channel':
      return '#0EA5E9';
    case 'trendline':
      return '#D97706';
    case 'zone':
      return '#6C63B5';
    case 'fib':
      return '#A855F7';
    case 'longPosition':
      return '#089981';
    case 'shortPosition':
      return '#F23645';
    case 'forecast':
      return '#089981';
    case 'barsPattern':
      return '#2962FF';
    case 'ghostFeed':
      return '#089981';
    case 'anchoredVwap':
      return '#2962FF';
    case 'fixedVolumeProfile':
      return '#2962FF';
    case 'anchoredVolumeProfile':
      return '#7C3AED';
    case 'priceRange':
      return '#2962FF';
    case 'dateRange':
      return '#2962FF';
    case 'measure':
      return '#0EA5E9';
  }
}

export function requiredClicksForTool(kind: DrawingKind): 1 | 2 | 3 {
  if (
    kind === 'support' ||
    kind === 'resistance' ||
    kind === 'longPosition' ||
    kind === 'shortPosition' ||
    kind === 'anchoredVwap' ||
    kind === 'anchoredVolumeProfile'
  ) {
    return 1;
  }
  if (kind === 'channel' || kind === 'barsPattern') return 3;
  return 2;
}

export function toolHintText(kind: DrawingKind, placedCount: number): string {
  if (kind === 'support') return 'Support Line: Click any price level on the chart to place support';
  if (kind === 'resistance')
    return 'Resistance Line: Click any price level on the chart to place resistance';
  if (kind === 'longPosition')
    return 'Long Position: Click entry point on chart (drag green Target, red Stop & Entry handles after placing)';
  if (kind === 'shortPosition')
    return 'Short Position: Click entry point on chart (drag green Target, red Stop & Entry handles after placing)';
  if (kind === 'forecast') {
    return placedCount === 0
      ? 'Position Forecast (1/2): Click start bar & price'
      : 'Position Forecast (2/2): Click future target price & bar · Esc to cancel';
  }
  if (kind === 'barsPattern') {
    if (placedCount === 0) return 'Bars Pattern (1/3): Click start bar of historical pattern to copy';
    if (placedCount === 1) return 'Bars Pattern (2/3): Click end bar of historical pattern';
    return 'Bars Pattern (3/3): Click target anchor on chart to paste projected bars · Esc to cancel';
  }
  if (kind === 'ghostFeed') {
    return placedCount === 0
      ? 'Ghost Feed (1/2): Click start bar & price'
      : 'Ghost Feed (2/2): Click future target bar & price to project candles · Esc to cancel';
  }
  if (kind === 'anchoredVwap') {
    return 'Anchored VWAP: Click any candle bar to anchor VWAP forward from that point';
  }
  if (kind === 'fixedVolumeProfile') {
    return placedCount === 0
      ? 'Fixed Range Volume Profile (1/2): Click start bar of range'
      : 'Fixed Range Volume Profile (2/2): Click end bar to plot POC & Value Area · Esc to cancel';
  }
  if (kind === 'anchoredVolumeProfile') {
    return 'Anchored Volume Profile: Click anchor candle to plot volume profile through latest bar';
  }
  if (kind === 'priceRange') {
    return placedCount === 0
      ? 'Price Range (1/2): Click start price level'
      : 'Price Range (2/2): Click end price level to measure Δ & % · Esc to cancel';
  }
  if (kind === 'dateRange') {
    return placedCount === 0
      ? 'Date Range (1/2): Click start bar'
      : 'Date Range (2/2): Click end bar to measure bars, duration & volume · Esc to cancel';
  }
  if (kind === 'trendline') {
    return placedCount === 0
      ? 'Trendline: Click point 1 (start)'
      : 'Trendline: Click point 2 (end) · Esc to cancel';
  }
  if (kind === 'channel') {
    if (placedCount === 0) return 'Parallel Channel (1/3): Click point 1 to start base trendline';
    if (placedCount === 1) return 'Parallel Channel (2/3): Click point 2 to finish base trendline';
    return 'Parallel Channel (3/3): Move & click to set parallel channel width';
  }
  if (kind === 'zone') {
    return placedCount === 0
      ? 'S/R Zone Box (1/2): Click first corner of supply/demand zone'
      : 'S/R Zone Box (2/2): Click opposite corner to complete zone';
  }
  if (kind === 'fib') {
    return placedCount === 0
      ? 'Fibonacci Retracement (1/2): Click swing start (high or low)'
      : 'Fibonacci Retracement (2/2): Click swing end to plot 0%–100% levels';
  }
  return placedCount === 0
    ? 'Date & Price Range (1/2): Click start bar/price'
    : 'Date & Price Range (2/2): Click target bar/price to measure Δ, %, bars & volume';
}

/**
 * Create default 3-point anchors [entry, target, stop] for a TradingView-style Long/Short Position tool
 * using recent ATR(14) for realistic initial risk/reward (2:1 R:R, extending 16 bars right).
 */
export function createPositionAnchors(
  entry: ChartAnchorPoint,
  side: 'long' | 'short',
  candles: OHLCVCandle[]
): ChartAnchorPoint[] {
  let atr = entry.price * 0.015;
  if (candles.length >= 15) {
    let trSum = 0;
    const count = Math.min(14, candles.length - 1);
    const start = candles.length - count;
    for (let i = start; i < candles.length; i++) {
      const c = candles[i];
      const prevClose = candles[i - 1].close;
      const tr = Math.max(c.high - c.low, Math.abs(c.high - prevClose), Math.abs(c.low - prevClose));
      trSum += tr;
    }
    const calcAtr = trSum / count;
    if (Number.isFinite(calcAtr) && calcAtr > 0) {
      atr = Math.max(calcAtr * 1.25, entry.price * 0.004);
    }
  }

  const risk = round2(Math.max(0.5, atr));
  const reward = round2(risk * 2);
  const endLogical = entry.logical + 16;
  const endBar =
    endLogical >= 0 && endLogical < candles.length ? candles[Math.round(endLogical)] : null;

  const targetPrice =
    side === 'long' ? round2(entry.price + reward) : round2(Math.max(0.05, entry.price - reward));
  const stopPrice =
    side === 'long' ? round2(Math.max(0.05, entry.price - risk)) : round2(entry.price + risk);

  return [
    entry,
    {
      time: endBar ? endBar.time : null,
      logical: endLogical,
      price: targetPrice,
    },
    {
      time: endBar ? endBar.time : null,
      logical: endLogical,
      price: stopPrice,
    },
  ];
}

export function formatForecastDuration(bars: number, timeframe: Timeframe): string {
  const n = Math.max(0, Math.round(bars));
  if (timeframe === '5m') {
    const mins = n * 5;
    if (mins < 60) return `${mins}m`;
    const h = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
  }
  if (timeframe === '15m') {
    const mins = n * 15;
    if (mins < 60) return `${mins}m`;
    const h = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
  }
  if (timeframe === '1H') {
    return n >= 7 ? `${Math.round((n / 6.25) * 10) / 10}d` : `${n}h`;
  }
  if (timeframe === '1W') return `${n}w`;
  return `${n}d`;
}

const IST_OFFSET_SEC = 19_800; // UTC+5:30 (India Standard Time)
const MONTHS_SHORT_IST = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/**
 * Generate future trading-session timestamps (Unix seconds) strictly after `lastTimeSec`,
 * respecting IST NSE/BSE market weekdays (Mon–Fri) and intraday trading hours (09:15–15:30 IST).
 */
export function generateFutureBarTimestamps(
  lastTimeSec: number,
  timeframe: Timeframe,
  count: number
): number[] {
  if (!Number.isFinite(lastTimeSec) || count <= 0) return [];
  const out: number[] = [];

  if (timeframe === '1W') {
    let cur = lastTimeSec;
    for (let i = 0; i < count; i++) {
      cur += 7 * 86_400;
      out.push(cur);
    }
    return out;
  }

  if (timeframe === '1D') {
    let cur = lastTimeSec;
    while (out.length < count) {
      cur += 86_400;
      const dIst = new Date((cur + IST_OFFSET_SEC) * 1000);
      const dow = dIst.getUTCDay();
      if (dow === 0 || dow === 6) continue; // Skip Sunday & Saturday
      out.push(cur);
    }
    return out;
  }

  // Intraday timeframes: 5m, 15m, 1H within NSE 09:15–15:30 IST sessions
  const stepMin = timeframe === '5m' ? 5 : timeframe === '15m' ? 15 : 60;
  const openMin = 9 * 60 + 15; // 09:15 IST
  const closeMin = 15 * 60 + 30; // 15:30 IST

  let istMs = (lastTimeSec + IST_OFFSET_SEC) * 1000;
  while (out.length < count) {
    istMs += stepMin * 60 * 1000;
    const d = new Date(istMs);
    const curMin = d.getUTCHours() * 60 + d.getUTCMinutes();
    if (curMin > closeMin) {
      // Advance to next weekday at 09:15 IST
      d.setUTCDate(d.getUTCDate() + 1);
      while (d.getUTCDay() === 0 || d.getUTCDay() === 6) {
        d.setUTCDate(d.getUTCDate() + 1);
      }
      d.setUTCHours(Math.floor(openMin / 60), openMin % 60, 0, 0);
      istMs = d.getTime();
    } else if (d.getUTCDay() === 0 || d.getUTCDay() === 6) {
      while (d.getUTCDay() === 0 || d.getUTCDay() === 6) {
        d.setUTCDate(d.getUTCDate() + 1);
      }
      d.setUTCHours(Math.floor(openMin / 60), openMin % 60, 0, 0);
      istMs = d.getTime();
    }
    const utcSec = Math.floor(istMs / 1000) - IST_OFFSET_SEC;
    if (utcSec > lastTimeSec && (out.length === 0 || utcSec > out[out.length - 1])) {
      out.push(utcSec);
    }
  }
  return out;
}

/**
 * Resolve any logical bar index (historical OR future right-margin projection) to a Unix timestamp.
 */
export function resolveLogicalTimestamp(
  logical: number,
  candles: OHLCVCandle[],
  timeframe: Timeframe,
  precomputedFutureTimes?: number[]
): number | null {
  if (candles.length === 0 || !Number.isFinite(logical)) return null;
  const idx = Math.round(logical);
  if (idx >= 0 && idx < candles.length) {
    return candles[idx].time;
  }
  if (idx >= candles.length) {
    const offset = idx - candles.length;
    if (precomputedFutureTimes && offset < precomputedFutureTimes.length) {
      return precomputedFutureTimes[offset];
    }
    const lastTime = candles[candles.length - 1].time;
    const generated = generateFutureBarTimestamps(lastTime, timeframe, offset + 1);
    return generated[offset] ?? null;
  }
  // Extrapolate slightly before earliest historical bar if needed
  const stepSec =
    candles.length >= 2
      ? Math.max(60, candles[1].time - candles[0].time)
      : timeframe === '1W'
        ? 7 * 86_400
        : timeframe === '1D'
          ? 86_400
          : 900;
  return candles[0].time + idx * stepSec;
}

/**
 * Format a Unix timestamp in IST for chart forecast & date-range readouts.
 */
export function formatChartDateLabel(
  unixSec: number | null,
  timeframe: Timeframe,
  includeYear = true
): string {
  if (unixSec === null || !Number.isFinite(unixSec)) return '';
  const d = new Date((unixSec + IST_OFFSET_SEC) * 1000);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mon = MONTHS_SHORT_IST[d.getUTCMonth()];
  const yy = String(d.getUTCFullYear()).slice(-2);
  const isIntraday = timeframe === '5m' || timeframe === '15m' || timeframe === '1H';
  if (isIntraday) {
    const hh = String(d.getUTCHours()).padStart(2, '0');
    const mm = String(d.getUTCMinutes()).padStart(2, '0');
    return `${dd} ${mon} ${hh}:${mm}`;
  }
  return includeYear ? `${dd} ${mon} '${yy}` : `${dd} ${mon}`;
}

export type ForecastModelType = 'linear' | 'momentum';

export interface ForecastPoint {
  step: number;
  logical: number;
  mid: number;
  upper1: number;
  lower1: number;
  upper2: number;
  lower2: number;
}

export interface PriceForecastProjection {
  startLogical: number;
  startPrice: number;
  horizon: number;
  model: ForecastModelType;
  direction: 'bullish' | 'bearish' | 'neutral';
  points: ForecastPoint[];
  endMid: number;
  endUpper1: number;
  endLower1: number;
  endUpper2: number;
  endLower2: number;
  changePct: number;
  confidenceR2: number;
}

/**
 * Compute statistical price forecast path & ±1σ / ±2σ ATR-volatility projection cone
 * extending `horizon` future bars past the latest candle.
 */
export function computePriceForecast(
  candles: OHLCVCandle[],
  horizon: number,
  model: ForecastModelType = 'linear'
): PriceForecastProjection | null {
  if (candles.length < 20 || horizon < 3) return null;

  const lookback = Math.min(45, candles.length);
  const slice = candles.slice(candles.length - lookback);
  const lastIdx = candles.length - 1;
  const lastClose = candles[lastIdx].close;
  if (!Number.isFinite(lastClose) || lastClose <= 0) return null;

  // Compute ATR(14) & bar-to-bar close return std-dev for honest volatility expansion
  const atrLen = Math.min(14, slice.length - 1);
  let trSum = 0;
  for (let i = slice.length - atrLen; i < slice.length; i++) {
    const c = slice[i];
    const p = slice[i - 1].close;
    trSum += Math.max(c.high - c.low, Math.abs(c.high - p), Math.abs(c.low - p));
  }
  const atr = trSum / atrLen;

  const rets: number[] = [];
  for (let i = 1; i < slice.length; i++) {
    if (slice[i - 1].close > 0) {
      rets.push((slice[i].close - slice[i - 1].close) / slice[i - 1].close);
    }
  }
  const meanRet = rets.reduce((a, b) => a + b, 0) / Math.max(1, rets.length);
  const variance =
    rets.reduce((acc, r) => acc + (r - meanRet) * (r - meanRet), 0) / Math.max(1, rets.length);
  const retStd = Math.sqrt(variance);
  const perBarSigma = Math.max(atr * 0.65, lastClose * retStd, lastClose * 0.002);

  // Recency-weighted linear regression on close prices
  let sumW = 0;
  let sumWX = 0;
  let sumWY = 0;
  let sumWXX = 0;
  let sumWXY = 0;
  for (let i = 0; i < slice.length; i++) {
    const w = 1 + (i / slice.length) * 1.5; // emphasize recent trend slightly
    const x = i;
    const y = slice[i].close;
    sumW += w;
    sumWX += w * x;
    sumWY += w * y;
    sumWXX += w * x * x;
    sumWXY += w * x * y;
  }
  const meanX = sumWX / sumW;
  const meanY = sumWY / sumW;
  const denom = sumWXX - sumW * meanX * meanX;
  const regSlope = Math.abs(denom) > 1e-9 ? (sumWXY - sumW * meanX * meanY) / denom : 0;

  // Compute R² fit quality
  let ssTot = 0;
  let ssRes = 0;
  for (let i = 0; i < slice.length; i++) {
    const pred = meanY + regSlope * (i - meanX);
    ssTot += (slice[i].close - meanY) ** 2;
    ssRes += (slice[i].close - pred) ** 2;
  }
  const confidenceR2 = ssTot > 1e-9 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 0;

  // EMA(9) vs EMA(21) momentum slope for 'momentum' mode
  const calcEmaSeries = (period: number) => {
    const k = 2 / (period + 1);
    const out: number[] = [slice[0].close];
    for (let i = 1; i < slice.length; i++) {
      out.push(slice[i].close * k + out[i - 1] * (1 - k));
    }
    return out;
  };
  const emaFast = calcEmaSeries(9);
  const emaSlow = calcEmaSeries(21);
  const recentSpan = Math.min(6, slice.length - 1);
  const emaSlope =
    ((emaFast[slice.length - 1] - emaFast[slice.length - 1 - recentSpan]) / recentSpan) * 0.65 +
    ((emaSlow[slice.length - 1] - emaSlow[slice.length - 1 - recentSpan]) / recentSpan) * 0.35;

  // Cap extreme per-bar drift so projections stay realistic
  const maxStepDrift = perBarSigma * 0.65;
  const rawSlope = model === 'momentum' ? emaSlope : regSlope;
  const slopePerBar = Math.max(-maxStepDrift, Math.min(maxStepDrift, rawSlope));

  const points: ForecastPoint[] = [];
  for (let s = 0; s <= horizon; s++) {
    // Gently dampen linear extrapolation over longer horizons (mean-reversion realism)
    const effectiveStep = model === 'momentum' ? s * (1 - 0.008 * s) : s * (1 - 0.004 * s);
    const mid = Math.max(0.05, round2(lastClose + slopePerBar * effectiveStep));
    const spread1 = perBarSigma * Math.sqrt(s);
    const spread2 = spread1 * 1.85;
    points.push({
      step: s,
      logical: lastIdx + s,
      mid,
      upper1: round2(mid + spread1),
      lower1: Math.max(0.05, round2(mid - spread1)),
      upper2: round2(mid + spread2),
      lower2: Math.max(0.05, round2(mid - spread2)),
    });
  }

  const endPt = points[points.length - 1];
  const changePct = ((endPt.mid - lastClose) / lastClose) * 100;
  const direction: 'bullish' | 'bearish' | 'neutral' =
    changePct > 0.35 ? 'bullish' : changePct < -0.35 ? 'bearish' : 'neutral';

  return {
    startLogical: lastIdx,
    startPrice: lastClose,
    horizon,
    model,
    direction,
    points,
    endMid: endPt.mid,
    endUpper1: endPt.upper1,
    endLower1: endPt.lower1,
    endUpper2: endPt.upper2,
    endLower2: endPt.lower2,
    changePct: round2(changePct),
    confidenceR2: round2(confidenceR2),
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Snap a raw (logical, price) pointer coordinate to the closest OHLC value on the nearest candle
 * when Magnet Mode is enabled (TradingView-style wick snapping).
 */
export function snapPointToCandle(
  logical: number,
  price: number,
  candles: OHLCVCandle[],
  magnetEnabled: boolean
): ChartAnchorPoint {
  const nearestIdx = Math.round(logical);
  if (nearestIdx < 0 || nearestIdx >= candles.length) {
    return {
      time: null,
      logical: Math.round(logical * 10) / 10,
      price: round2(price),
    };
  }

  const bar = candles[nearestIdx];
  if (!magnetEnabled) {
    return {
      time: bar.time,
      logical: nearestIdx,
      price: round2(price),
    };
  }

  const candidates = [bar.high, bar.low, bar.open, bar.close];
  let closest = candidates[0];
  let bestDist = Math.abs(price - closest);
  for (let i = 1; i < candidates.length; i++) {
    const d = Math.abs(price - candidates[i]);
    if (d < bestDist) {
      bestDist = d;
      closest = candidates[i];
    }
  }

  return {
    time: bar.time,
    logical: nearestIdx,
    price: round2(closest),
  };
}

/**
 * Resolve an anchor point back to its current logical bar index so drawings remain
 * pinned to exact candle timestamps even when newer candles stream in.
 */
export function resolveAnchorLogical(
  point: ChartAnchorPoint,
  timeToIndex: Map<number, number>
): number {
  if (point.time !== null) {
    const exactIdx = timeToIndex.get(point.time);
    if (exactIdx !== undefined) return exactIdx;
  }
  return point.logical;
}

/**
 * Compute Auto Support & Resistance horizontal levels using swing pivot clustering.
 */
export function computeAutoSupportResistance(
  candles: OHLCVCandle[],
  lookback: number
): ChartDrawing[] {
  if (candles.length < 15) return [];
  const startIdx = Math.max(0, candles.length - lookback);
  const slice = candles.slice(startIdx);
  const lastClose = candles[candles.length - 1].close;
  const pivotLeftRight = slice.length >= 60 ? 3 : 2;

  interface PivotCandidate {
    price: number;
    time: number;
    logical: number;
    kind: 'high' | 'low';
  }

  const pivots: PivotCandidate[] = [];
  for (let i = pivotLeftRight; i < slice.length - pivotLeftRight; i++) {
    let isHigh = true;
    let isLow = true;
    for (let k = 1; k <= pivotLeftRight; k++) {
      if (slice[i].high <= slice[i - k].high || slice[i].high < slice[i + k].high) {
        isHigh = false;
      }
      if (slice[i].low >= slice[i - k].low || slice[i].low > slice[i + k].low) {
        isLow = false;
      }
    }
    if (isHigh) {
      pivots.push({
        price: slice[i].high,
        time: slice[i].time,
        logical: startIdx + i,
        kind: 'high',
      });
    }
    if (isLow) {
      pivots.push({
        price: slice[i].low,
        time: slice[i].time,
        logical: startIdx + i,
        kind: 'low',
      });
    }
  }

  if (pivots.length === 0) return [];

  // Cluster nearby pivots within 0.85% price band
  const clusters: Array<{
    sumPrice: number;
    count: number;
    latestTime: number;
    latestLogical: number;
  }> = [];

  for (const p of pivots) {
    let matched = false;
    for (const c of clusters) {
      const avg = c.sumPrice / c.count;
      if (Math.abs(p.price - avg) / avg <= 0.0085) {
        c.sumPrice += p.price;
        c.count += 1;
        if (p.logical > c.latestLogical) {
          c.latestLogical = p.logical;
          c.latestTime = p.time;
        }
        matched = true;
        break;
      }
    }
    if (!matched) {
      clusters.push({
        sumPrice: p.price,
        count: 1,
        latestTime: p.time,
        latestLogical: p.logical,
      });
    }
  }

  const ranked = clusters
    .map((c) => ({
      price: round2(c.sumPrice / c.count),
      touches: c.count,
      time: c.latestTime,
      logical: c.latestLogical,
      distPct: Math.abs(c.sumPrice / c.count - lastClose) / lastClose,
    }))
    .filter((c) => c.distPct <= 0.25);

  const supports = ranked
    .filter((c) => c.price < lastClose * 0.998)
    .sort((a, b) => b.touches - a.touches || a.distPct - b.distPct)
    .slice(0, 3)
    .sort((a, b) => b.price - a.price);

  const resistances = ranked
    .filter((c) => c.price > lastClose * 1.002)
    .sort((a, b) => b.touches - a.touches || a.distPct - b.distPct)
    .slice(0, 3)
    .sort((a, b) => a.price - b.price);

  const out: ChartDrawing[] = [];
  supports.forEach((s, idx) => {
    out.push({
      id: `auto-sr-s-${idx + 1}`,
      kind: 'support',
      source: 'auto',
      label: `Auto S${idx + 1} (${s.touches}t)`,
      color: '#16A34A',
      visible: true,
      points: [{ time: s.time, logical: s.logical, price: s.price }],
      meta: { touches: s.touches },
    });
  });

  resistances.forEach((r, idx) => {
    out.push({
      id: `auto-sr-r-${idx + 1}`,
      kind: 'resistance',
      source: 'auto',
      label: `Auto R${idx + 1} (${r.touches}t)`,
      color: '#DC2626',
      visible: true,
      points: [{ time: r.time, logical: r.logical, price: r.price }],
      meta: { touches: r.touches },
    });
  });

  return out;
}

/**
 * Compute an Auto Parallel Price Channel using linear regression midline + upper/lower envelope rails.
 */
export function computeAutoParallelChannel(
  candles: OHLCVCandle[],
  lookback: number
): ChartDrawing | null {
  if (candles.length < 20) return null;
  const startIdx = Math.max(0, candles.length - lookback);
  const endIdx = candles.length - 1;
  const n = endIdx - startIdx + 1;
  if (n < 15) return null;

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;

  for (let i = 0; i < n; i++) {
    const y = candles[startIdx + i].close;
    sumX += i;
    sumY += y;
    sumXY += i * y;
    sumXX += i * i;
  }

  const denom = n * sumXX - sumX * sumX;
  if (Math.abs(denom) < 1e-9) return null;

  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;

  // Use 96th percentile / trimmed extrema so single freak wicks don't blow up channel width
  const upperDevs: number[] = [];
  const lowerDevs: number[] = [];
  for (let i = 0; i < n; i++) {
    const mid = intercept + slope * i;
    upperDevs.push(candles[startIdx + i].high - mid);
    lowerDevs.push(candles[startIdx + i].low - mid);
  }
  upperDevs.sort((a, b) => a - b);
  lowerDevs.sort((a, b) => a - b);

  const upperOffset = upperDevs[Math.min(upperDevs.length - 1, Math.floor(upperDevs.length * 0.96))];
  const lowerOffset = lowerDevs[Math.max(0, Math.floor(lowerDevs.length * 0.04))];

  const startLower = round2(intercept + lowerOffset);
  const endLower = round2(intercept + slope * (n - 1) + lowerOffset);
  const startUpper = round2(intercept + upperOffset);

  const meanPrice = sumY / n;
  const totalMovePct = meanPrice > 0 ? ((slope * (n - 1)) / meanPrice) * 100 : 0;
  const direction: 'Ascending' | 'Descending' | 'Horizontal' =
    totalMovePct > 2.5 ? 'Ascending' : totalMovePct < -2.5 ? 'Descending' : 'Horizontal';

  const color =
    direction === 'Ascending'
      ? '#16A34A'
      : direction === 'Descending'
        ? '#DC2626'
        : '#0EA5E9';

  return {
    id: `auto-channel-${lookback}`,
    kind: 'channel',
    source: 'auto',
    label: `Auto ${direction} Channel (${n}b)`,
    color,
    visible: true,
    extendRight: true,
    points: [
      { time: candles[startIdx].time, logical: startIdx, price: startLower },
      { time: candles[endIdx].time, logical: endIdx, price: endLower },
      { time: candles[startIdx].time, logical: startIdx, price: startUpper },
    ],
    meta: {
      direction,
      slopePctPerBar: meanPrice > 0 ? (slope / meanPrice) * 100 : 0,
    },
  };
}

/**
 * Compute Auto Support & Resistance Trendlines from prominent swing pivots.
 */
export function computeAutoTrendlines(
  candles: OHLCVCandle[],
  lookback: number
): ChartDrawing[] {
  if (candles.length < 25) return [];
  const startIdx = Math.max(0, candles.length - lookback);
  const slice = candles.slice(startIdx);
  const wing = 4;

  const swingHighs: Array<{ idx: number; time: number; price: number }> = [];
  const swingLows: Array<{ idx: number; time: number; price: number }> = [];

  for (let i = wing; i < slice.length - wing; i++) {
    let isH = true;
    let isL = true;
    for (let k = 1; k <= wing; k++) {
      if (slice[i].high <= slice[i - k].high || slice[i].high < slice[i + k].high) isH = false;
      if (slice[i].low >= slice[i - k].low || slice[i].low > slice[i + k].low) isL = false;
    }
    if (isH) swingHighs.push({ idx: startIdx + i, time: slice[i].time, price: slice[i].high });
    if (isL) swingLows.push({ idx: startIdx + i, time: slice[i].time, price: slice[i].low });
  }

  const out: ChartDrawing[] = [];

  // Uptrend Support Trendline: connect lowest early swing low to a higher recent swing low
  if (swingLows.length >= 2) {
    const recentLows = swingLows.slice(-5);
    let p1 = recentLows[0];
    let p2 = recentLows[recentLows.length - 1];
    for (let i = 0; i < recentLows.length - 1; i++) {
      if (recentLows[i].price < p1.price) p1 = recentLows[i];
    }
    const afterP1 = recentLows.filter((p) => p.idx > p1.idx + 4);
    if (afterP1.length > 0) {
      p2 = afterP1[afterP1.length - 1];
      out.push({
        id: `auto-tl-support-${lookback}`,
        kind: 'trendline',
        source: 'auto',
        label: 'Auto Support Trendline',
        color: '#16A34A',
        visible: true,
        extendRight: true,
        points: [
          { time: p1.time, logical: p1.idx, price: round2(p1.price) },
          { time: p2.time, logical: p2.idx, price: round2(p2.price) },
        ],
      });
    }
  }

  // Downtrend Resistance Trendline: connect highest early swing high to a recent swing high
  if (swingHighs.length >= 2) {
    const recentHighs = swingHighs.slice(-5);
    let p1 = recentHighs[0];
    for (let i = 0; i < recentHighs.length - 1; i++) {
      if (recentHighs[i].price > p1.price) p1 = recentHighs[i];
    }
    const afterP1 = recentHighs.filter((p) => p.idx > p1.idx + 4);
    if (afterP1.length > 0) {
      const p2 = afterP1[afterP1.length - 1];
      out.push({
        id: `auto-tl-resistance-${lookback}`,
        kind: 'trendline',
        source: 'auto',
        label: 'Auto Resistance Trendline',
        color: '#DC2626',
        visible: true,
        extendRight: true,
        points: [
          { time: p1.time, logical: p1.idx, price: round2(p1.price) },
          { time: p2.time, logical: p2.idx, price: round2(p2.price) },
        ],
      });
    }
  }

  return out;
}

/**
 * Compute Auto Fibonacci Retracement across the dominant swing high & swing low in the lookback window.
 */
export function computeAutoFibonacci(
  candles: OHLCVCandle[],
  lookback: number
): ChartDrawing | null {
  if (candles.length < 15) return null;
  const startIdx = Math.max(0, candles.length - lookback);
  let highIdx = startIdx;
  let lowIdx = startIdx;

  for (let i = startIdx + 1; i < candles.length; i++) {
    if (candles[i].high > candles[highIdx].high) highIdx = i;
    if (candles[i].low < candles[lowIdx].low) lowIdx = i;
  }

  if (highIdx === lowIdx) return null;

  // Order anchors chronologically: if low came first => uptrend retracement (low -> high), else downtrend (high -> low)
  const firstIsLow = lowIdx < highIdx;
  const p1 = firstIsLow
    ? { time: candles[lowIdx].time, logical: lowIdx, price: round2(candles[lowIdx].low) }
    : { time: candles[highIdx].time, logical: highIdx, price: round2(candles[highIdx].high) };
  const p2 = firstIsLow
    ? { time: candles[highIdx].time, logical: highIdx, price: round2(candles[highIdx].high) }
    : { time: candles[lowIdx].time, logical: lowIdx, price: round2(candles[lowIdx].low) };

  return {
    id: `auto-fib-${lookback}`,
    kind: 'fib',
    source: 'auto',
    label: `Auto Fib (${firstIsLow ? 'Bull' : 'Bear'} Swing)`,
    color: '#A855F7',
    visible: true,
    points: [p1, p2],
  };
}

export function buildAllAutoDrawings(
  candles: OHLCVCandle[],
  config: AutoDrawingConfig
): ChartDrawing[] {
  const drawings: ChartDrawing[] = [];
  if (config.autoSR) {
    drawings.push(...computeAutoSupportResistance(candles, config.lookback));
  }
  if (config.autoChannel) {
    const ch = computeAutoParallelChannel(candles, config.lookback);
    if (ch) drawings.push(ch);
  }
  if (config.autoTrendlines) {
    drawings.push(...computeAutoTrendlines(candles, config.lookback));
  }
  if (config.autoFib) {
    const fib = computeAutoFibonacci(candles, config.lookback);
    if (fib) drawings.push(fib);
  }
  return drawings;
}

const DRAWINGS_STORAGE_PREFIX = 'tradeforge_chart_drawings_v1:';

export function loadManualDrawings(symbol: string, timeframe: Timeframe): ChartDrawing[] {
  try {
    const raw = localStorage.getItem(`${DRAWINGS_STORAGE_PREFIX}${symbol}:${timeframe}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (d): d is ChartDrawing =>
        d &&
        typeof d.id === 'string' &&
        typeof d.kind === 'string' &&
        Array.isArray(d.points) &&
        d.points.length >= 1
    );
  } catch {
    return [];
  }
}

export function saveManualDrawings(
  symbol: string,
  timeframe: Timeframe,
  drawings: ChartDrawing[]
): void {
  try {
    localStorage.setItem(
      `${DRAWINGS_STORAGE_PREFIX}${symbol}:${timeframe}`,
      JSON.stringify(drawings)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export interface AnchoredVwapPoint {
  logical: number;
  vwap: number;
  upper: number;
  lower: number;
}

export interface AnchoredVwapResult {
  startIdx: number;
  points: AnchoredVwapPoint[];
  latestVwap: number;
}

/**
 * Compute Anchored VWAP (cumulative volume-weighted typical price + ±1σ std dev bands)
 * starting from the chosen candle index through the latest bar.
 */
export function computeAnchoredVwapSeries(
  candles: OHLCVCandle[],
  startLogical: number
): AnchoredVwapResult | null {
  if (candles.length === 0) return null;
  const startIdx = Math.max(0, Math.min(candles.length - 1, Math.round(startLogical)));
  let cumPV = 0;
  let cumV = 0;
  let cumP2V = 0;
  const points: AnchoredVwapPoint[] = [];

  for (let i = startIdx; i < candles.length; i++) {
    const c = candles[i];
    const tp = (c.high + c.low + c.close) / 3;
    const vol = Math.max(1, c.volume || 1);
    cumPV += tp * vol;
    cumV += vol;
    cumP2V += tp * tp * vol;
    const vwap = cumPV / cumV;
    const variance = Math.max(0, cumP2V / cumV - vwap * vwap);
    const std = Math.sqrt(variance);
    points.push({
      logical: i,
      vwap: round2(vwap),
      upper: round2(vwap + std),
      lower: round2(vwap - std),
    });
  }

  if (points.length === 0) return null;
  return {
    startIdx,
    points,
    latestVwap: points[points.length - 1].vwap,
  };
}

export interface VolumeProfileRow {
  low: number;
  high: number;
  mid: number;
  buyVol: number;
  sellVol: number;
  totalVol: number;
  inValueArea: boolean;
}

export interface VolumeProfileResult {
  startIdx: number;
  endIdx: number;
  minPrice: number;
  maxPrice: number;
  rows: VolumeProfileRow[];
  maxRowVol: number;
  pocIdx: number;
  pocPrice: number;
  pocVol: number;
  vah: number;
  val: number;
  totalVol: number;
}

/**
 * Compute TradingView-style Volume Profile (Fixed Range or Anchored)
 * with Up/Down volume split, Point of Control (POC), and 70% Value Area (VAH / VAL).
 */
export function computeVolumeProfile(
  candles: OHLCVCandle[],
  startLogical: number,
  endLogical: number,
  rowCount = 24
): VolumeProfileResult | null {
  if (candles.length === 0) return null;
  const rawStart = Math.round(Math.min(startLogical, endLogical));
  const rawEnd = Math.round(Math.max(startLogical, endLogical));
  const startIdx = Math.max(0, Math.min(candles.length - 1, rawStart));
  const endIdx = Math.max(startIdx, Math.min(candles.length - 1, rawEnd));

  let minPrice = Infinity;
  let maxPrice = -Infinity;
  for (let i = startIdx; i <= endIdx; i++) {
    const c = candles[i];
    if (c.low < minPrice) minPrice = c.low;
    if (c.high > maxPrice) maxPrice = c.high;
  }
  if (!Number.isFinite(minPrice) || !Number.isFinite(maxPrice) || maxPrice <= minPrice) {
    return null;
  }

  const bins = Math.max(8, Math.min(40, rowCount));
  const step = (maxPrice - minPrice) / bins;
  const rows: VolumeProfileRow[] = Array.from({ length: bins }, (_, idx) => ({
    low: minPrice + idx * step,
    high: minPrice + (idx + 1) * step,
    mid: round2(minPrice + (idx + 0.5) * step),
    buyVol: 0,
    sellVol: 0,
    totalVol: 0,
    inValueArea: false,
  }));

  let totalVol = 0;
  for (let i = startIdx; i <= endIdx; i++) {
    const c = candles[i];
    const vol = Math.max(1, c.volume || 1);
    const isUp = c.close >= c.open;
    const lowBin = Math.max(0, Math.min(bins - 1, Math.floor((c.low - minPrice) / step)));
    const highBin = Math.max(lowBin, Math.min(bins - 1, Math.floor((c.high - minPrice) / step)));
    const span = highBin - lowBin + 1;
    const perBin = vol / span;
    for (let b = lowBin; b <= highBin; b++) {
      if (isUp) rows[b].buyVol += perBin;
      else rows[b].sellVol += perBin;
      rows[b].totalVol += perBin;
    }
    totalVol += vol;
  }

  let pocIdx = 0;
  let maxRowVol = 0;
  for (let b = 0; b < bins; b++) {
    if (rows[b].totalVol > maxRowVol) {
      maxRowVol = rows[b].totalVol;
      pocIdx = b;
    }
  }
  if (maxRowVol <= 0) return null;

  // Expand 70% Value Area outward from POC
  const targetVaVol = totalVol * 0.7;
  let vaVol = rows[pocIdx].totalVol;
  let lo = pocIdx;
  let hi = pocIdx;
  rows[pocIdx].inValueArea = true;

  while (vaVol < targetVaVol && (lo > 0 || hi < bins - 1)) {
    const downVol = lo > 0 ? rows[lo - 1].totalVol : -1;
    const upVol = hi < bins - 1 ? rows[hi + 1].totalVol : -1;
    if (upVol >= downVol && hi < bins - 1) {
      hi++;
      rows[hi].inValueArea = true;
      vaVol += rows[hi].totalVol;
    } else if (lo > 0) {
      lo--;
      rows[lo].inValueArea = true;
      vaVol += rows[lo].totalVol;
    } else {
      break;
    }
  }

  return {
    startIdx,
    endIdx,
    minPrice: round2(minPrice),
    maxPrice: round2(maxPrice),
    rows,
    maxRowVol,
    pocIdx,
    pocPrice: rows[pocIdx].mid,
    pocVol: rows[pocIdx].totalVol,
    vah: round2(rows[hi].high),
    val: round2(rows[lo].low),
    totalVol,
  };
}

export interface ProjectedGhostBar {
  logical: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

/**
 * Copy a historical range of candles [srcStart..srcEnd] and project their relative
 * percentage shape onto a destination anchor (logical, price).
 */
export function computeBarsPatternProjection(
  candles: OHLCVCandle[],
  srcStartLogical: number,
  srcEndLogical: number,
  destLogical: number,
  destPrice: number
): ProjectedGhostBar[] {
  if (candles.length < 2 || destPrice <= 0) return [];
  const s0 = Math.max(0, Math.min(candles.length - 1, Math.round(Math.min(srcStartLogical, srcEndLogical))));
  const s1 = Math.max(s0, Math.min(candles.length - 1, Math.round(Math.max(srcStartLogical, srcEndLogical))));
  const basePrice = candles[s0]?.open || candles[s0]?.close || 1;
  if (basePrice <= 0) return [];

  const scale = destPrice / basePrice;
  const maxBars = Math.min(60, s1 - s0 + 1);
  const out: ProjectedGhostBar[] = [];
  for (let i = 0; i < maxBars; i++) {
    const src = candles[s0 + i];
    if (!src) break;
    out.push({
      logical: Math.round(destLogical) + i,
      open: round2(src.open * scale),
      high: round2(src.high * scale),
      low: round2(src.low * scale),
      close: round2(src.close * scale),
    });
  }
  return out;
}

/**
 * Generate a deterministic synthetic candlestick Ghost Feed connecting startAnchor to endAnchor
 * using recent ATR volatility so the path looks realistic and never flickers on redraw.
 */
export function computeGhostFeedProjection(
  candles: OHLCVCandle[],
  startLogical: number,
  startPrice: number,
  endLogical: number,
  endPrice: number,
  seedId: string
): ProjectedGhostBar[] {
  const steps = Math.max(3, Math.min(48, Math.round(Math.abs(endLogical - startLogical))));
  const dir = endLogical >= startLogical ? 1 : -1;

  // Estimate ATR(14) for realistic candle body & wick sizing
  let atr = Math.abs(startPrice) * 0.01;
  if (candles.length >= 15) {
    let trSum = 0;
    const start = candles.length - 14;
    for (let i = start; i < candles.length; i++) {
      const c = candles[i];
      const p = candles[i - 1].close;
      trSum += Math.max(c.high - c.low, Math.abs(c.high - p), Math.abs(c.low - p));
    }
    const calc = trSum / 14;
    if (Number.isFinite(calc) && calc > 0) atr = calc;
  }

  // Simple deterministic LCG seeded by drawing id
  let hash = 2166136261;
  for (let i = 0; i < seedId.length; i++) {
    hash ^= seedId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const rand = () => {
    hash = (Math.imul(hash, 1664525) + 1013904223) >>> 0;
    return hash / 4294967296;
  };

  const out: ProjectedGhostBar[] = [];
  let prevClose = startPrice;
  const amp = Math.min(atr * 0.85, Math.max(atr * 0.35, Math.abs(endPrice - startPrice) * 0.18));

  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const linearTarget = startPrice + (endPrice - startPrice) * t;
    // Brownian bridge noise vanishes smoothly at t=1 so final bar lands right on endPrice
    const noise = i === steps ? 0 : (rand() - 0.5) * 2 * amp * Math.sin(Math.PI * t);
    const close = Math.max(0.05, linearTarget + noise);
    const open = prevClose;
    const wickUp = (0.15 + rand() * 0.45) * atr;
    const wickDown = (0.15 + rand() * 0.45) * atr;
    const high = Math.max(open, close) + wickUp;
    const low = Math.max(0.05, Math.min(open, close) - wickDown);
    out.push({
      logical: Math.round(startLogical) + i * dir,
      open: round2(open),
      high: round2(high),
      low: round2(low),
      close: round2(close),
    });
    prevClose = close;
  }
  return out;
}

