import { OHLCVCandle } from '../types/tradeforge';

export const SEASONALITY_MONTHS = [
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

export type PineTextSize = 'auto' | 'tiny' | 'small' | 'normal' | 'large' | 'huge';

export interface SeasonalityCell {
  year: number;
  monthIndex: number; // 0..11
  returnPct: number | null; // decimal ratio, e.g. 0.0425 => +4.25%
  open: number | null;
  close: number | null;
  prevClose: number | null;
  high: number | null;
  low: number | null;
}

export interface SeasonalityYearRow {
  year: number;
  months: SeasonalityCell[]; // always length 12
  annualCompounded: number | null; // compounded return across available months of that year
  positiveMonths: number;
  observedMonths: number;
}

export interface SeasonalityMonthStats {
  monthIndex: number; // 0..11
  label: (typeof SEASONALITY_MONTHS)[number];
  sum: number; // Pine Script sum_ (arithmetic sum of monthly returns, decimal)
  avg: number; // Pine Script avg_ (mean monthly return, decimal)
  count: number; // Pine Script count_ (non-na months)
  countPos: number; // Pine Script count_pos_ (returns > 0)
  countNeg: number; // Pine Script count_neg_ (returns < 0)
  winRate: number; // Pine Script count_pos_ / count_ (decimal 0..1)
  best: { year: number; returnPct: number } | null;
  worst: { year: number; returnPct: number } | null;
}

export interface SeasonalityMatrixResult {
  requestedStartYear: number;
  effectiveStartYear: number;
  endYear: number;
  firstDataYear: number;
  lastDataYear: number;
  rows: SeasonalityYearRow[];
  monthStats: SeasonalityMonthStats[]; // always length 12
  strongestMonth: SeasonalityMonthStats | null;
  weakestMonth: SeasonalityMonthStats | null;
  totalObservedMonths: number;
  totalPositiveMonths: number;
  overallWinRate: number;
  overallAvgMonthly: number;
  maxAbsReturn: number;
}

/**
 * Exact TypeScript equivalent of Pine Script v5 `f_array_stats(array_)`:
 * computes [sum_, avg_, count_, count_pos_, count_neg_] ignoring null (na) entries.
 */
export function computeArrayStats(values: Array<number | null>): {
  sum: number;
  avg: number;
  count: number;
  countPos: number;
  countNeg: number;
  winRate: number;
} {
  let countPos = 0;
  let countNeg = 0;
  let count = 0;
  let sum = 0;

  for (const elem of values) {
    if (elem !== null && Number.isFinite(elem)) {
      sum += elem;
      count += 1;
      if (elem > 0) countPos += 1;
      else if (elem < 0) countNeg += 1;
    }
  }

  const avg = count > 0 ? sum / count : 0;
  const winRate = count > 0 ? countPos / count : 0;
  return { sum, avg, count, countPos, countNeg, winRate };
}

/**
 * Aggregate daily or weekly OHLCV candles into monthly bars (used as offline fallback
 * when the live multi-year monthly endpoint is temporarily unreachable).
 */
export function aggregateCandlesToMonthly(candles: OHLCVCandle[]): OHLCVCandle[] {
  if (candles.length === 0) return [];
  const sorted = [...candles].sort((a, b) => a.time - b.time);
  const byMonth = new Map<string, OHLCVCandle>();

  for (const c of sorted) {
    const ist = new Date((c.time + 19_800) * 1000);
    const key = `${ist.getUTCFullYear()}-${String(ist.getUTCMonth() + 1).padStart(2, '0')}`;
    const existing = byMonth.get(key);
    if (!existing) {
      byMonth.set(key, { ...c });
    } else {
      existing.high = Math.max(existing.high, c.high);
      existing.low = Math.min(existing.low, c.low);
      existing.close = c.close;
      existing.volume += c.volume;
      existing.time = Math.max(existing.time, c.time);
    }
  }

  return Array.from(byMonth.values()).sort((a, b) => a.time - b.time);
}

/**
 * Exact implementation of TradingView Pine Script v5 "Seasonality Monthly v2.0":
 * - Monthly percentage change: chg_pct_ = close / close[1] - 1
 * - Start year: year_start_ = math.max(firstYear, i_year_start)
 * - Builds year × 12 matrix and computes AVG, SUM, +ive (count_pos / count), and WR (count_pos / count)
 */
export function buildSeasonalityMatrix(
  monthlyCandles: OHLCVCandle[],
  requestedStartYear = 2000
): SeasonalityMatrixResult | null {
  if (!monthlyCandles || monthlyCandles.length === 0) return null;

  const sorted = [...monthlyCandles].sort((a, b) => a.time - b.time);

  // Deduplicate by IST calendar (year, monthIndex) to guarantee one bar per calendar month
  const uniqueMonthly: Array<{
    year: number;
    monthIndex: number;
    candle: OHLCVCandle;
  }> = [];

  const seenMonth = new Map<string, number>();
  for (const candle of sorted) {
    if (!Number.isFinite(candle.close) || candle.close <= 0) continue;
    const istDate = new Date((candle.time + 19_800) * 1000);
    const year = istDate.getUTCFullYear();
    const monthIndex = istDate.getUTCMonth(); // 0..11
    const key = `${year}-${monthIndex}`;
    const existingIdx = seenMonth.get(key);
    if (existingIdx !== undefined) {
      const prev = uniqueMonthly[existingIdx].candle;
      uniqueMonthly[existingIdx].candle = {
        time: Math.max(prev.time, candle.time),
        open: prev.open,
        high: Math.max(prev.high, candle.high),
        low: Math.min(prev.low, candle.low),
        close: candle.close,
        volume: prev.volume + candle.volume,
      };
    } else {
      seenMonth.set(key, uniqueMonthly.length);
      uniqueMonthly.push({ year, monthIndex, candle });
    }
  }

  if (uniqueMonthly.length === 0) return null;

  const firstDataYear = uniqueMonthly[0].year;
  const lastDataYear = uniqueMonthly[uniqueMonthly.length - 1].year;
  const currentIstYear = new Date(Date.now() + 19_800 * 1000).getUTCFullYear();

  const effectiveStartYear = Math.max(firstDataYear, requestedStartYear);
  const endYear = Math.max(lastDataYear, Math.min(currentIstYear, lastDataYear));

  if (effectiveStartYear > endYear) return null;

  const numYears = endYear - effectiveStartYear + 1;
  const cellGrid: SeasonalityCell[][] = Array.from({ length: numYears }, (_, rowIdx) => {
    const yr = effectiveStartYear + rowIdx;
    return Array.from({ length: 12 }, (_, mIdx) => ({
      year: yr,
      monthIndex: mIdx,
      returnPct: null,
      open: null,
      close: null,
      prevClose: null,
      high: null,
      low: null,
    }));
  });

  let maxAbsReturn = 0.01;

  for (let i = 0; i < uniqueMonthly.length; i++) {
    const entry = uniqueMonthly[i];
    const prevEntry = i > 0 ? uniqueMonthly[i - 1] : null;
    // Exact Pine Script formula: nz(close / close[1] - 1)
    const chgPct =
      prevEntry && prevEntry.candle.close > 0
        ? entry.candle.close / prevEntry.candle.close - 1
        : 0;

    if (entry.year >= effectiveStartYear && entry.year <= endYear) {
      const rowIdx = entry.year - effectiveStartYear;
      const cell = cellGrid[rowIdx][entry.monthIndex];
      cell.returnPct = chgPct;
      cell.open = entry.candle.open;
      cell.close = entry.candle.close;
      cell.prevClose = prevEntry ? prevEntry.candle.close : null;
      cell.high = entry.candle.high;
      cell.low = entry.candle.low;
      if (Math.abs(chgPct) > maxAbsReturn) {
        maxAbsReturn = Math.abs(chgPct);
      }
    }
  }

  const rows: SeasonalityYearRow[] = cellGrid.map((months, rowIdx) => {
    const year = effectiveStartYear + rowIdx;
    let compoundFactor = 1;
    let observedMonths = 0;
    let positiveMonths = 0;

    for (const c of months) {
      if (c.returnPct !== null) {
        compoundFactor *= 1 + c.returnPct;
        observedMonths += 1;
        if (c.returnPct > 0) positiveMonths += 1;
      }
    }

    return {
      year,
      months,
      annualCompounded: observedMonths > 0 ? compoundFactor - 1 : null,
      positiveMonths,
      observedMonths,
    };
  });

  const monthStats: SeasonalityMonthStats[] = SEASONALITY_MONTHS.map((label, mIdx) => {
    const colValues = rows.map((r) => r.months[mIdx].returnPct);
    const stats = computeArrayStats(colValues);

    let best: { year: number; returnPct: number } | null = null;
    let worst: { year: number; returnPct: number } | null = null;

    for (const r of rows) {
      const val = r.months[mIdx].returnPct;
      if (val === null) continue;
      if (!best || val > best.returnPct) best = { year: r.year, returnPct: val };
      if (!worst || val < worst.returnPct) worst = { year: r.year, returnPct: val };
    }

    return {
      monthIndex: mIdx,
      label,
      sum: stats.sum,
      avg: stats.avg,
      count: stats.count,
      countPos: stats.countPos,
      countNeg: stats.countNeg,
      winRate: stats.winRate,
      best,
      worst,
    };
  });

  const populatedMonths = monthStats.filter((m) => m.count > 0);
  const strongestMonth =
    populatedMonths.length > 0
      ? populatedMonths.reduce((a, b) => (b.avg > a.avg ? b : a))
      : null;
  const weakestMonth =
    populatedMonths.length > 0
      ? populatedMonths.reduce((a, b) => (b.avg < a.avg ? b : a))
      : null;

  let totalObservedMonths = 0;
  let totalPositiveMonths = 0;
  let totalReturnSum = 0;
  for (const m of monthStats) {
    totalObservedMonths += m.count;
    totalPositiveMonths += m.countPos;
    totalReturnSum += m.sum;
  }

  return {
    requestedStartYear,
    effectiveStartYear,
    endYear,
    firstDataYear,
    lastDataYear,
    rows,
    monthStats,
    strongestMonth,
    weakestMonth,
    totalObservedMonths,
    totalPositiveMonths,
    overallWinRate: totalObservedMonths > 0 ? totalPositiveMonths / totalObservedMonths : 0,
    overallAvgMonthly: totalObservedMonths > 0 ? totalReturnSum / totalObservedMonths : 0,
    maxAbsReturn,
  };
}

export function formatSeasonalityPct(val: number | null, showPlus = false): string {
  if (val === null || !Number.isFinite(val)) return '—';
  const pct = val * 100;
  const sign = showPlus && pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}

export function exportSeasonalityCsv(
  exchange: string,
  symbol: string,
  matrix: SeasonalityMatrixResult
): string {
  const header = ['Year', ...SEASONALITY_MONTHS, 'Annual_Compounded'].join(',');
  const yearLines = matrix.rows.map((r) => {
    const cells = r.months.map((m) =>
      m.returnPct !== null ? `${(m.returnPct * 100).toFixed(2)}%` : ''
    );
    const ann = r.annualCompounded !== null ? `${(r.annualCompounded * 100).toFixed(2)}%` : '';
    return [r.year, ...cells, ann].join(',');
  });

  const avgLine = ['AVG', ...matrix.monthStats.map((m) => `${(m.avg * 100).toFixed(2)}%`), ''].join(',');
  const sumLine = ['SUM', ...matrix.monthStats.map((m) => `${(m.sum * 100).toFixed(2)}%`), ''].join(',');
  const posLine = ['+ive', ...matrix.monthStats.map((m) => `${m.countPos}/${m.count}`), ''].join(',');
  const wrLine = ['WR', ...matrix.monthStats.map((m) => `${(m.winRate * 100).toFixed(2)}%`), ''].join(',');

  return [
    `Seasonality Monthly Performance - ${exchange}:${symbol}`,
    header,
    ...yearLines,
    avgLine,
    sumLine,
    posLine,
    wrLine,
  ].join('\n');
}
