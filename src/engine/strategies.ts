import {
  ConditionGroup,
  IndicatorField,
  Instrument,
  MovingAverageType,
  ScanMatch,
  ScanRun,
  ScoreBreakdown,
  ScoreComponentDetail,
  ScoreWeights,
  Strategy,
  StrategyRule,
  TechnicalSnapshot,
  UniverseId,
} from '../types/tradeforge';
import { calcMovingAverage } from './indicators';

const customMaCache = new WeakMap<TechnicalSnapshot['candles'], Map<string, (number | null)[]>>();

function getCachedMA(
  snap: TechnicalSnapshot,
  maType: MovingAverageType,
  period: number
): (number | null)[] {
  const len = Math.max(1, Math.floor(period));
  let map = customMaCache.get(snap.candles);
  if (!map) {
    map = new Map();
    customMaCache.set(snap.candles, map);
  }
  const key = `${maType}:${len}`;
  let series = map.get(key);
  if (!series) {
    series = calcMovingAverage(snap.candles, len, maType);
    map.set(key, series);
  }
  return series;
}

export const DEFAULT_SCORE_WEIGHTS: ScoreWeights = {
  trend: 25,
  momentum: 20,
  volume: 20,
  pattern: 15,
  riskReward: 10,
  sector: 10,
};

function getSeriesValueAt(
  snap: TechnicalSnapshot,
  inst: Instrument,
  field: StrategyRule['leftField'],
  period: number | undefined,
  offsetFromEnd: number
): number | null {
  const idx = snap.candles.length - 1 - offsetFromEnd;
  if (idx < 0) return null;
  const candle = snap.candles[idx];

  switch (field) {
    case 'close':
      return candle.close;
    case 'open':
      return candle.open;
    case 'high':
      return candle.high;
    case 'low':
      return candle.low;
    case 'volume':
      return candle.volume;
    case 'EMA': {
      const p = period ?? 50;
      if (p === 9) return snap.series.ema9[idx];
      if (p === 20) return snap.series.ema20[idx];
      if (p === 50) return snap.series.ema50[idx];
      if (p === 200) return snap.series.ema200[idx];
      return getCachedMA(snap, 'EMA', p)[idx];
    }
    case 'SMA': {
      const p = period ?? 50;
      if (p === 20) return snap.series.sma20[idx];
      if (p === 50) return snap.series.sma50[idx];
      if (p === 200) return snap.series.sma200[idx];
      return getCachedMA(snap, 'SMA', p)[idx];
    }
    case 'WMA':
      return getCachedMA(snap, 'WMA', period ?? 21)[idx];
    case 'VWMA':
      return getCachedMA(snap, 'VWMA', period ?? 21)[idx];
    case 'RSI':
      return snap.series.rsi14[idx];
    case 'RVOL': {
      const avg = snap.series.volSma20[idx];
      return avg && avg > 0 ? Math.round((candle.volume / avg) * 100) / 100 : null;
    }
    case 'ADX':
      return snap.series.adx14[idx];
    case 'MACD_HIST':
      return snap.series.macdHist[idx];
    case 'BB_WIDTH': {
      const u = snap.series.bbUpper[idx];
      const l = snap.series.bbLower[idx];
      const m = snap.series.bbMiddle[idx];
      return u !== null && l !== null && m && m > 0 ? Math.round(((u - l) / m) * 10000) / 100 : null;
    }
    case 'PRICE_52W_HIGH_PCT':
      return snap.distFrom52wHighPct;
    case 'SUPERTREND_DIR':
      return snap.series.supertrendDir[idx] === 'bullish' ? 1 : -1;
    case 'PE':
      return inst.fundamentals.pe;
    case 'ROE':
      return inst.fundamentals.roe;
    case 'ROCE':
      return inst.fundamentals.roce;
    case 'DEBT_TO_EQUITY':
      return inst.fundamentals.debtToEquity;
    default:
      return null;
  }
}

export function formatRuleLabel(rule: StrategyRule): string {
  const left =
    rule.leftType === 'price'
      ? rule.leftField.toUpperCase()
      : `${rule.leftField}${rule.leftPeriod ? `(${rule.leftPeriod})` : ''}`;

  const opMap: Record<StrategyRule['operator'], string> = {
    greater_than: '>',
    less_than: '<',
    between: 'between',
    crosses_above: 'crosses above',
    crosses_below: 'crosses below',
  };

  if (rule.operator === 'between') {
    return `${left} between ${rule.rightMin ?? 0} and ${rule.rightMax ?? 100}`;
  }
  const right =
    rule.rightType === 'indicator'
      ? `${rule.rightField}${rule.rightPeriod ? `(${rule.rightPeriod})` : ''}`
      : `${rule.rightValue ?? 0}`;

  return `${left} ${opMap[rule.operator]} ${right}`;
}

export function evaluateRule(
  rule: StrategyRule,
  snap: TechnicalSnapshot,
  inst: Instrument
): { passed: boolean; summary: string } {
  const leftCur = getSeriesValueAt(snap, inst, rule.leftField, rule.leftPeriod, 0);
  if (leftCur === null) {
    return { passed: false, summary: `${formatRuleLabel(rule)} (data unavailable)` };
  }

  if (rule.operator === 'between') {
    const min = rule.rightMin ?? 0;
    const max = rule.rightMax ?? 100;
    const passed = leftCur >= min && leftCur <= max;
    return {
      passed,
      summary: `${formatRuleLabel(rule)} [actual: ${leftCur.toFixed(2)}]`,
    };
  }

  const rightCur =
    rule.rightType === 'indicator' && rule.rightField
      ? getSeriesValueAt(snap, inst, rule.rightField, rule.rightPeriod, 0)
      : (rule.rightValue ?? 0);

  if (rightCur === null) {
    return { passed: false, summary: `${formatRuleLabel(rule)} (data unavailable)` };
  }

  if (rule.operator === 'greater_than') {
    return {
      passed: leftCur > rightCur,
      summary: `${formatRuleLabel(rule)} [${leftCur.toFixed(2)} vs ${rightCur.toFixed(2)}]`,
    };
  }

  if (rule.operator === 'less_than') {
    return {
      passed: leftCur < rightCur,
      summary: `${formatRuleLabel(rule)} [${leftCur.toFixed(2)} vs ${rightCur.toFixed(2)}]`,
    };
  }

  // Crossover checks strictly use completed bar t vs bar t-1
  const leftPrev = getSeriesValueAt(snap, inst, rule.leftField, rule.leftPeriod, 1);
  const rightPrev =
    rule.rightType === 'indicator' && rule.rightField
      ? getSeriesValueAt(snap, inst, rule.rightField, rule.rightPeriod, 1)
      : (rule.rightValue ?? 0);

  if (leftPrev === null || rightPrev === null) {
    return { passed: false, summary: `${formatRuleLabel(rule)} (insufficient prior bars)` };
  }

  if (rule.operator === 'crosses_above') {
    return {
      passed: leftPrev <= rightPrev && leftCur > rightCur,
      summary: `${formatRuleLabel(rule)} [prev ${leftPrev.toFixed(2)} -> ${leftCur.toFixed(2)}]`,
    };
  }

  return {
    passed: leftPrev >= rightPrev && leftCur < rightCur,
    summary: `${formatRuleLabel(rule)} [prev ${leftPrev.toFixed(2)} -> ${leftCur.toFixed(2)}]`,
  };
}

export function evaluateConditionGroup(
  group: ConditionGroup,
  snap: TechnicalSnapshot,
  inst: Instrument
): { matched: boolean; matchedLabels: string[] } {
  const results = group.rules.map((r) => evaluateRule(r, snap, inst));
  let mainPassed =
    group.rules.length === 0
      ? true
      : group.logic === 'AND'
        ? results.every((r) => r.passed)
        : results.some((r) => r.passed);

  const matchedLabels = results.filter((r) => r.passed).map((r) => r.summary);

  if (group.nestedGroup && group.nestedGroup.rules.length > 0) {
    const nestedResults = group.nestedGroup.rules.map((r) => evaluateRule(r, snap, inst));
    const nestedPassed =
      group.nestedGroup.logic === 'AND'
        ? nestedResults.every((r) => r.passed)
        : nestedResults.some((r) => r.passed);
    nestedResults.filter((r) => r.passed).forEach((r) => matchedLabels.push(r.summary));
    mainPassed = group.logic === 'AND' ? mainPassed && nestedPassed : mainPassed || nestedPassed;
  }

  return { matched: mainPassed, matchedLabels };
}

export function computeStockScore(
  snap: TechnicalSnapshot,
  sectorAvgChangePct: number,
  weights: ScoreWeights = DEFAULT_SCORE_WEIGHTS
): ScoreBreakdown {
  const missingDataNotes: string[] = [];

  // 1. Trend Strength (0-100)
  let trendRaw = 45;
  if (snap.ema50 !== null && snap.ema200 !== null) {
    if (snap.close > snap.ema50 && snap.ema50 > snap.ema200) trendRaw = 82;
    else if (snap.close > snap.ema50) trendRaw = 68;
    else if (snap.close < snap.ema50 && snap.ema50 < snap.ema200) trendRaw = 25;
    if (snap.adx14 !== null && snap.adx14 >= 22 && trendRaw >= 68) trendRaw = Math.min(98, trendRaw + 12);
    if (snap.supertrendDir === 'bullish') trendRaw = Math.min(100, trendRaw + 5);
  } else {
    missingDataNotes.push('EMA 200 unavailable due to limited history');
  }

  // 2. Momentum (0-100)
  let momentumRaw = 50;
  if (snap.rsi14 !== null) {
    if (snap.rsi14 >= 55 && snap.rsi14 <= 70) momentumRaw = 88;
    else if (snap.rsi14 > 70 && snap.rsi14 <= 78) momentumRaw = 72;
    else if (snap.rsi14 >= 48 && snap.rsi14 < 55) momentumRaw = 64;
    else if (snap.rsi14 <= 35) momentumRaw = 58; // Reversal watch
    else momentumRaw = 36;
    if (snap.macdHist !== null && snap.macdHist > 0) momentumRaw = Math.min(98, momentumRaw + 8);
  } else {
    missingDataNotes.push('RSI(14) unavailable');
  }

  // 3. Volume Confirmation (0-100)
  const volumeRaw =
    snap.rvol >= 1.8
      ? 95
      : snap.rvol >= 1.4
        ? 84
        : snap.rvol >= 1.15
          ? 70
          : snap.rvol >= 0.85
            ? 55
            : 38;

  // 4. Pattern Quality (0-100)
  const topChart = snap.chartPatterns[0];
  const topCandle = snap.candlestickPatterns[0];
  const patternRaw = topChart
    ? topChart.qualityScore
    : topCandle
      ? topCandle.volumeConfirmed || topCandle.nearKeyLevel
        ? 74
        : 60
      : 48;

  // 5. Risk/Reward Suitability (0-100)
  const atr = snap.atr14 ?? snap.close * 0.02;
  const nearestSup = snap.supportLevels[0]?.price ?? snap.swingLow;
  const nearestRes = snap.resistanceLevels[0]?.price ?? snap.close + atr * 2.5;
  const riskDist = Math.max(0.5, snap.close - nearestSup);
  const rewardDist = Math.max(0.5, nearestRes - snap.close);
  const rr = rewardDist / riskDist;
  const riskRewardRaw = rr >= 2.5 ? 92 : rr >= 1.8 ? 80 : rr >= 1.2 ? 64 : 45;

  // 6. Sector & Market Alignment (0-100)
  const sectorRaw =
    sectorAvgChangePct >= 1.0
      ? 90
      : sectorAvgChangePct >= 0.3
        ? 76
        : sectorAvgChangePct >= -0.2
          ? 58
          : 38;

  const components: ScoreComponentDetail[] = [
    {
      key: 'trend',
      label: 'Trend Strength',
      weight: weights.trend,
      rawScore: trendRaw,
      weightedContribution: Math.round(((trendRaw * weights.trend) / 100) * 10) / 10,
      reason: `${snap.trendDirection} structure${snap.adx14 ? `, ADX ${snap.adx14.toFixed(1)}` : ''}`,
    },
    {
      key: 'momentum',
      label: 'Momentum',
      weight: weights.momentum,
      rawScore: momentumRaw,
      weightedContribution: Math.round(((momentumRaw * weights.momentum) / 100) * 10) / 10,
      reason: snap.rsi14 !== null ? `RSI ${snap.rsi14.toFixed(1)} · ${snap.momentumStatus}` : 'Insufficient bars',
    },
    {
      key: 'volume',
      label: 'Volume Confirmation',
      weight: weights.volume,
      rawScore: volumeRaw,
      weightedContribution: Math.round(((volumeRaw * weights.volume) / 100) * 10) / 10,
      reason: `RVOL ${snap.rvol.toFixed(2)}x (${snap.volumeStatus})`,
    },
    {
      key: 'pattern',
      label: 'Pattern Quality',
      weight: weights.pattern,
      rawScore: patternRaw,
      weightedContribution: Math.round(((patternRaw * weights.pattern) / 100) * 10) / 10,
      reason: topChart
        ? `${topChart.patternType} (${topChart.status})`
        : topCandle
          ? topCandle.name
          : 'No active pattern detected',
    },
    {
      key: 'riskReward',
      label: 'Risk/Reward Suitability',
      weight: weights.riskReward,
      rawScore: riskRewardRaw,
      weightedContribution: Math.round(((riskRewardRaw * weights.riskReward) / 100) * 10) / 10,
      reason: `Est. structural R:R ~1:${Math.min(5, rr).toFixed(1)}`,
    },
    {
      key: 'sector',
      label: 'Sector & Market Alignment',
      weight: weights.sector,
      rawScore: sectorRaw,
      weightedContribution: Math.round(((sectorRaw * weights.sector) / 100) * 10) / 10,
      reason: `Sector avg ${sectorAvgChangePct >= 0 ? '+' : ''}${sectorAvgChangePct.toFixed(2)}%`,
    },
  ];

  const total = Math.round(components.reduce((acc, c) => acc + c.weightedContribution, 0));
  const classification: ScoreBreakdown['classification'] =
    total >= 85
      ? 'Strong rule alignment'
      : total >= 70
        ? 'Good rule alignment'
        : total >= 55
          ? 'Watchlist candidate'
          : total >= 40
            ? 'Weak setup'
            : 'Filtered candidate';

  return { total, classification, components, missingDataNotes };
}

export function runStrategyScan(
  strategies: Strategy[],
  instruments: Instrument[],
  snapshotsBySymbol: Record<string, TechnicalSnapshot>,
  sectorAvgMap: Record<string, number>,
  weights: ScoreWeights,
  universeOverride?: UniverseId
): ScanRun {
  const t0 = performance.now();
  const startedAtUtc = new Date().toISOString();
  const matches: ScanMatch[] = [];
  const seenKeys = new Set<string>();

  const targetUniverse = universeOverride ?? 'NIFTY_500';
  const eligibleInstruments = instruments.filter((inst) => inst.indexes.includes(targetUniverse));

  let failedStocks = 0;
  let skippedStocks = 0;

  for (const inst of eligibleInstruments) {
    const snap = snapshotsBySymbol[inst.symbol];
    if (!snap) {
      skippedStocks += 1;
      continue;
    }

    const sectorAvg = sectorAvgMap[inst.sector] ?? 0;
    const score = computeStockScore(snap, sectorAvg, weights);

    for (const strat of strategies) {
      const versionObj =
        strat.versions.find((v) => v.versionNumber === strat.activeVersion) ??
        strat.versions[strat.versions.length - 1];
      if (!versionObj) continue;

      if (!inst.indexes.includes(versionObj.config.universe)) continue;

      const evalResult = evaluateConditionGroup(versionObj.config.conditions, snap, inst);
      if (!evalResult.matched) continue;

      const dedupKey = `${inst.symbol}::${strat.id}`;
      if (seenKeys.has(dedupKey)) continue;
      seenKeys.add(dedupKey);

      const atr = snap.atr14 ?? snap.close * 0.02;
      const slConfig = versionObj.config.stopLoss;
      let slPrice = snap.swingLow - atr * 0.5;
      if (slConfig.method === 'atr') slPrice = snap.close - atr * slConfig.value;
      else if (slConfig.method === 'fixed_pct') slPrice = snap.close * (1 - slConfig.value / 100);
      else if (slConfig.method === 'support' && snap.supportLevels[0])
        slPrice = snap.supportLevels[0].price - atr * 0.25;
      else if (slConfig.method === 'supertrend' && snap.supertrend && snap.supertrend < snap.close)
        slPrice = snap.supertrend;

      slPrice = Math.round(Math.min(slPrice, snap.close * 0.985) * 100) / 100;
      const riskPerShare = Math.max(0.5, snap.close - slPrice);
      const ratio = versionObj.config.target.ratio || 2;
      const target1 = Math.round((snap.close + riskPerShare * ratio) * 100) / 100;

      matches.push({
        symbol: inst.symbol,
        strategyId: strat.id,
        strategyName: strat.name,
        strategyVersion: versionObj.versionNumber,
        score,
        close: snap.close,
        changePct: snap.changePct,
        rvol: snap.rvol,
        rsi14: snap.rsi14,
        trendDirection: snap.trendDirection,
        suggestedEntry: snap.close,
        suggestedStopLoss: slPrice,
        suggestedTarget1: target1,
        riskRewardRatio: ratio,
        matchedConditions: evalResult.matchedLabels,
        setupType:
          strat.category === 'Reversal' && snap.rsi14 !== null && snap.rsi14 > 65
            ? 'Bearish'
            : snap.trendDirection === 'Bearish' && strat.category !== 'Reversal'
              ? 'Bearish'
              : 'Bullish',
      });
    }
  }

  matches.sort((a, b) => b.score.total - a.score.total);
  const durationMs = Math.max(4, Math.round(performance.now() - t0));

  return {
    id: `scan-${Date.now()}`,
    startedAtUtc,
    completedAtUtc: new Date().toISOString(),
    durationMs,
    universe: targetUniverse,
    strategyIds: strategies.map((s) => s.id),
    strategyNames: strategies.map((s) => s.name),
    totalStocks: eligibleInstruments.length,
    processedStocks: eligibleInstruments.length - skippedStocks,
    matchingCount: matches.length,
    failedStocks,
    skippedStocks,
    matches,
  };
}

export const PREDEFINED_STRATEGIES: Strategy[] = [
  {
    id: 'strat-swing-momentum-breakout',
    name: 'Swing Momentum Breakout',
    category: 'Swing',
    description:
      'Identifies Nifty 500 equities trading above EMA 50 and EMA 200 with constructive RSI momentum (52–74) and expanding relative volume.',
    status: 'active',
    isTemplate: true,
    linkedWatchlistId: 'wl-momentum-breakouts',
    alertsEnabled: true,
    activeVersion: 1,
    createdAtUtc: '2026-11-15T06:00:00.000Z',
    updatedAtUtc: '2026-11-15T06:00:00.000Z',
    versions: [
      {
        versionNumber: 1,
        createdAtUtc: '2026-11-15T06:00:00.000Z',
        changeSummary: 'Initial library template',
        parentVersion: null,
        config: {
          universe: 'NIFTY_500',
          timeframe: '1D',
          conditions: {
            logic: 'AND',
            rules: [
              { id: 'r1', leftType: 'price', leftField: 'close', operator: 'greater_than', rightType: 'indicator', rightField: 'EMA', rightPeriod: 50 },
              { id: 'r2', leftType: 'indicator', leftField: 'EMA', leftPeriod: 50, operator: 'greater_than', rightType: 'indicator', rightField: 'EMA', rightPeriod: 200 },
              { id: 'r3', leftType: 'indicator', leftField: 'RSI', leftPeriod: 14, operator: 'between', rightType: 'range', rightMin: 52, rightMax: 74 },
              { id: 'r4', leftType: 'indicator', leftField: 'RVOL', leftPeriod: 20, operator: 'greater_than', rightType: 'number', rightValue: 1.3 },
            ],
          },
          stopLoss: { method: 'swing_low', value: 0.5 },
          target: { method: 'risk_reward', ratio: 2 },
        },
      },
    ],
  },
  {
    id: 'strat-volume-breakout',
    name: 'High-Volume Breakout',
    category: 'Momentum',
    description: 'Surfaces stocks experiencing 1.5x+ relative volume expansion while maintaining positive MACD histogram and bullish Supertrend.',
    status: 'active',
    isTemplate: true,
    linkedWatchlistId: 'wl-volume-breakouts',
    alertsEnabled: true,
    activeVersion: 1,
    createdAtUtc: '2026-11-15T06:00:00.000Z',
    updatedAtUtc: '2026-11-15T06:00:00.000Z',
    versions: [
      {
        versionNumber: 1,
        createdAtUtc: '2026-11-15T06:00:00.000Z',
        changeSummary: 'Initial library template',
        parentVersion: null,
        config: {
          universe: 'NIFTY_500',
          timeframe: '1D',
          conditions: {
            logic: 'AND',
            rules: [
              { id: 'r1', leftType: 'indicator', leftField: 'RVOL', leftPeriod: 20, operator: 'greater_than', rightType: 'number', rightValue: 1.5 },
              { id: 'r2', leftType: 'indicator', leftField: 'MACD_HIST', operator: 'greater_than', rightType: 'number', rightValue: 0 },
              { id: 'r3', leftType: 'indicator', leftField: 'SUPERTREND_DIR', operator: 'greater_than', rightType: 'number', rightValue: 0 },
            ],
          },
          stopLoss: { method: 'atr', value: 1.8 },
          target: { method: 'risk_reward', ratio: 2.2 },
        },
      },
    ],
  },
  {
    id: 'strat-52w-high-momentum',
    name: '52-Week High Proximity Breakout',
    category: 'Momentum',
    description: 'Tracks trend leaders trading within 5% of their 52-week highs with strong ADX trend intensity.',
    status: 'active',
    isTemplate: true,
    linkedWatchlistId: 'wl-confirmed-breakouts',
    alertsEnabled: true,
    activeVersion: 1,
    createdAtUtc: '2026-11-15T06:00:00.000Z',
    updatedAtUtc: '2026-11-15T06:00:00.000Z',
    versions: [
      {
        versionNumber: 1,
        createdAtUtc: '2026-11-15T06:00:00.000Z',
        changeSummary: 'Initial library template',
        parentVersion: null,
        config: {
          universe: 'NIFTY_500',
          timeframe: '1D',
          conditions: {
            logic: 'AND',
            rules: [
              { id: 'r1', leftType: 'indicator', leftField: 'PRICE_52W_HIGH_PCT', operator: 'greater_than', rightType: 'number', rightValue: -5 },
              { id: 'r2', leftType: 'price', leftField: 'close', operator: 'greater_than', rightType: 'indicator', rightField: 'EMA', rightPeriod: 20 },
              { id: 'r3', leftType: 'indicator', leftField: 'ADX', leftPeriod: 14, operator: 'greater_than', rightType: 'number', rightValue: 18 },
            ],
          },
          stopLoss: { method: 'atr', value: 2 },
          target: { method: 'risk_reward', ratio: 2.5 },
        },
      },
    ],
  },
  {
    id: 'strat-ema-pullback',
    name: 'EMA 20 Trend Pullback',
    category: 'Swing',
    description: 'Finds primary uptrend stocks (EMA 50 > EMA 200) consolidating constructively with RSI between 42 and 60.',
    status: 'active',
    isTemplate: true,
    linkedWatchlistId: 'wl-swing-opportunities',
    alertsEnabled: false,
    activeVersion: 1,
    createdAtUtc: '2026-11-16T06:00:00.000Z',
    updatedAtUtc: '2026-11-16T06:00:00.000Z',
    versions: [
      {
        versionNumber: 1,
        createdAtUtc: '2026-11-16T06:00:00.000Z',
        changeSummary: 'Initial library template',
        parentVersion: null,
        config: {
          universe: 'NIFTY_500',
          timeframe: '1D',
          conditions: {
            logic: 'AND',
            rules: [
              { id: 'r1', leftType: 'indicator', leftField: 'EMA', leftPeriod: 50, operator: 'greater_than', rightType: 'indicator', rightField: 'EMA', rightPeriod: 200 },
              { id: 'r2', leftType: 'price', leftField: 'close', operator: 'greater_than', rightType: 'indicator', rightField: 'EMA', rightPeriod: 50 },
              { id: 'r3', leftType: 'indicator', leftField: 'RSI', leftPeriod: 14, operator: 'between', rightType: 'range', rightMin: 42, rightMax: 62 },
            ],
          },
          stopLoss: { method: 'support', value: 0.5 },
          target: { method: 'risk_reward', ratio: 2 },
        },
      },
    ],
  },
  {
    id: 'strat-bollinger-squeeze',
    name: 'Bollinger Band Squeeze',
    category: 'Volatility',
    description: 'Detects low-volatility compression setups (BB Width < 8%) poised for range expansion.',
    status: 'active',
    isTemplate: true,
    linkedWatchlistId: 'wl-pattern-forming',
    alertsEnabled: false,
    activeVersion: 1,
    createdAtUtc: '2026-11-17T06:00:00.000Z',
    updatedAtUtc: '2026-11-17T06:00:00.000Z',
    versions: [
      {
        versionNumber: 1,
        createdAtUtc: '2026-11-17T06:00:00.000Z',
        changeSummary: 'Initial library template',
        parentVersion: null,
        config: {
          universe: 'NIFTY_500',
          timeframe: '1D',
          conditions: {
            logic: 'AND',
            rules: [
              { id: 'r1', leftType: 'indicator', leftField: 'BB_WIDTH', leftPeriod: 20, operator: 'less_than', rightType: 'number', rightValue: 8.0 },
              { id: 'r2', leftType: 'price', leftField: 'close', operator: 'greater_than', rightType: 'indicator', rightField: 'SMA', rightPeriod: 50 },
            ],
          },
          stopLoss: { method: 'swing_low', value: 0.5 },
          target: { method: 'risk_reward', ratio: 2.5 },
        },
      },
    ],
  },
  {
    id: 'strat-rsi-reversal',
    name: 'RSI Oversold Reversal Watch',
    category: 'Reversal',
    description: 'Monitors mean-reversion candidates where RSI(14) recovers from depressed levels with rising volume.',
    status: 'active',
    isTemplate: true,
    linkedWatchlistId: 'wl-bullish-reversals',
    alertsEnabled: false,
    activeVersion: 1,
    createdAtUtc: '2026-11-17T06:00:00.000Z',
    updatedAtUtc: '2026-11-17T06:00:00.000Z',
    versions: [
      {
        versionNumber: 1,
        createdAtUtc: '2026-11-17T06:00:00.000Z',
        changeSummary: 'Initial library template',
        parentVersion: null,
        config: {
          universe: 'NIFTY_500',
          timeframe: '1D',
          conditions: {
            logic: 'AND',
            rules: [
              { id: 'r1', leftType: 'indicator', leftField: 'RSI', leftPeriod: 14, operator: 'between', rightType: 'range', rightMin: 30, rightMax: 52 },
              { id: 'r2', leftType: 'indicator', leftField: 'MACD_HIST', operator: 'greater_than', rightType: 'number', rightValue: 0 },
              { id: 'r3', leftType: 'indicator', leftField: 'RVOL', leftPeriod: 20, operator: 'greater_than', rightType: 'number', rightValue: 1.1 },
            ],
          },
          stopLoss: { method: 'swing_low', value: 0.5 },
          target: { method: 'risk_reward', ratio: 2 },
        },
      },
    ],
  },
  {
    id: 'strat-golden-cross',
    name: 'Golden Cross Trend Leader',
    category: 'Trend',
    description: 'Long-term trend-following setup requiring SMA 50 above SMA 200 and price above EMA 20.',
    status: 'paused',
    isTemplate: true,
    linkedWatchlistId: 'wl-high-score',
    alertsEnabled: false,
    activeVersion: 1,
    createdAtUtc: '2026-11-18T06:00:00.000Z',
    updatedAtUtc: '2026-11-18T06:00:00.000Z',
    versions: [
      {
        versionNumber: 1,
        createdAtUtc: '2026-11-18T06:00:00.000Z',
        changeSummary: 'Initial library template',
        parentVersion: null,
        config: {
          universe: 'NIFTY_100',
          timeframe: '1D',
          conditions: {
            logic: 'AND',
            rules: [
              { id: 'r1', leftType: 'indicator', leftField: 'SMA', leftPeriod: 50, operator: 'greater_than', rightType: 'indicator', rightField: 'SMA', rightPeriod: 200 },
              { id: 'r2', leftType: 'price', leftField: 'close', operator: 'greater_than', rightType: 'indicator', rightField: 'EMA', rightPeriod: 20 },
              { id: 'r3', leftType: 'indicator', leftField: 'ADX', leftPeriod: 14, operator: 'greater_than', rightType: 'number', rightValue: 20 },
            ],
          },
          stopLoss: { method: 'supertrend', value: 1 },
          target: { method: 'risk_reward', ratio: 3 },
        },
      },
    ],
  },
  {
    id: 'strat-low-debt-high-roce',
    name: 'Low Debt High ROCE Quality Trend',
    category: 'Fundamental & Positional',
    description: 'Combines capital efficiency (ROCE > 20%, Debt/Equity < 0.3) with bullish price trend above EMA 50.',
    status: 'active',
    isTemplate: true,
    linkedWatchlistId: 'wl-fundamental-opps',
    alertsEnabled: false,
    activeVersion: 1,
    createdAtUtc: '2026-11-18T06:00:00.000Z',
    updatedAtUtc: '2026-11-18T06:00:00.000Z',
    versions: [
      {
        versionNumber: 1,
        createdAtUtc: '2026-11-18T06:00:00.000Z',
        changeSummary: 'Initial library template',
        parentVersion: null,
        config: {
          universe: 'NIFTY_500',
          timeframe: '1D',
          conditions: {
            logic: 'AND',
            rules: [
              { id: 'r1', leftType: 'indicator', leftField: 'ROCE', operator: 'greater_than', rightType: 'number', rightValue: 20 },
              { id: 'r2', leftType: 'indicator', leftField: 'DEBT_TO_EQUITY', operator: 'less_than', rightType: 'number', rightValue: 0.3 },
              { id: 'r3', leftType: 'price', leftField: 'close', operator: 'greater_than', rightType: 'indicator', rightField: 'EMA', rightPeriod: 50 },
            ],
          },
          stopLoss: { method: 'fixed_pct', value: 7 },
          target: { method: 'risk_reward', ratio: 2.5 },
        },
      },
    ],
  },
  {
    id: 'strat-ma-crossover-9-21',
    name: 'Moving Average Crossover Strategy (9/21 SMA)',
    category: 'Trend',
    description:
      'Pine Script v5 MA Crossover strategy: Long Entry when Fast MA (9) crosses above Slow MA (21), Exit on crossunder. Supports SMA, EMA, WMA, and VWMA.',
    status: 'active',
    isTemplate: true,
    linkedWatchlistId: 'wl-high-score',
    alertsEnabled: true,
    activeVersion: 1,
    createdAtUtc: '2026-12-10T06:00:00.000Z',
    updatedAtUtc: '2026-12-10T06:00:00.000Z',
    versions: [
      {
        versionNumber: 1,
        createdAtUtc: '2026-12-10T06:00:00.000Z',
        changeSummary: 'Pine Script v5 9/21 SMA Crossover Long Entry template',
        parentVersion: null,
        config: {
          universe: 'NIFTY_500',
          timeframe: '1D',
          conditions: {
            logic: 'AND',
            rules: [
              {
                id: 'r1',
                leftType: 'indicator',
                leftField: 'SMA',
                leftPeriod: 9,
                operator: 'crosses_above',
                rightType: 'indicator',
                rightField: 'SMA',
                rightPeriod: 21,
              },
            ],
          },
          stopLoss: { method: 'swing_low', value: 0.5 },
          target: { method: 'risk_reward', ratio: 2 },
        },
      },
    ],
  },
];

export const INDICATOR_OPTIONS: { value: IndicatorField; label: string; defaultPeriod?: number }[] = [
  { value: 'EMA', label: 'EMA', defaultPeriod: 50 },
  { value: 'SMA', label: 'SMA', defaultPeriod: 50 },
  { value: 'WMA', label: 'WMA', defaultPeriod: 21 },
  { value: 'VWMA', label: 'VWMA', defaultPeriod: 21 },
  { value: 'RSI', label: 'RSI', defaultPeriod: 14 },
  { value: 'RVOL', label: 'Relative Volume', defaultPeriod: 20 },
  { value: 'ADX', label: 'ADX', defaultPeriod: 14 },
  { value: 'MACD_HIST', label: 'MACD Histogram' },
  { value: 'BB_WIDTH', label: 'Bollinger Width (%)', defaultPeriod: 20 },
  { value: 'PRICE_52W_HIGH_PCT', label: 'Dist from 52W High (%)' },
  { value: 'SUPERTREND_DIR', label: 'Supertrend Dir (+1/-1)' },
  { value: 'PE', label: 'P/E Ratio' },
  { value: 'ROE', label: 'ROE (%)' },
  { value: 'ROCE', label: 'ROCE (%)' },
  { value: 'DEBT_TO_EQUITY', label: 'Debt / Equity' },
];
