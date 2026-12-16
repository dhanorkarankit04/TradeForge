import {
  BacktestConfig,
  BacktestEquityPoint,
  BacktestResult,
  BacktestSegmentStats,
  BacktestTrade,
  ConditionGroup,
  Instrument,
  MovingAverageType,
  Strategy,
  StrategyRule,
  TechnicalSnapshot,
} from '../types/tradeforge';
import { calcMovingAverage } from './indicators';

const backtestMaCache = new WeakMap<TechnicalSnapshot['candles'], Map<string, (number | null)[]>>();

function getBacktestMA(
  snap: TechnicalSnapshot,
  maType: MovingAverageType,
  period: number
): (number | null)[] {
  const len = Math.max(1, Math.floor(period));
  let map = backtestMaCache.get(snap.candles);
  if (!map) {
    map = new Map();
    backtestMaCache.set(snap.candles, map);
  }
  const key = `${maType}:${len}`;
  let series = map.get(key);
  if (!series) {
    series = calcMovingAverage(snap.candles, len, maType);
    map.set(key, series);
  }
  return series;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function getHistoricalValue(
  snap: TechnicalSnapshot,
  inst: Instrument,
  field: StrategyRule['leftField'],
  period: number | undefined,
  idx: number
): number | null {
  if (idx < 0 || idx >= snap.candles.length) return null;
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
      return getBacktestMA(snap, 'EMA', p)[idx];
    }
    case 'SMA': {
      const p = period ?? 50;
      if (p === 20) return snap.series.sma20[idx];
      if (p === 50) return snap.series.sma50[idx];
      if (p === 200) return snap.series.sma200[idx];
      return getBacktestMA(snap, 'SMA', p)[idx];
    }
    case 'WMA':
      return getBacktestMA(snap, 'WMA', period ?? 21)[idx];
    case 'VWMA':
      return getBacktestMA(snap, 'VWMA', period ?? 21)[idx];
    case 'RSI':
      return snap.series.rsi14[idx];
    case 'RVOL': {
      const avg = snap.series.volSma20[idx];
      return avg && avg > 0 ? candle.volume / avg : null;
    }
    case 'ADX':
      return snap.series.adx14[idx];
    case 'MACD_HIST':
      return snap.series.macdHist[idx];
    case 'BB_WIDTH': {
      const u = snap.series.bbUpper[idx];
      const l = snap.series.bbLower[idx];
      const m = snap.series.bbMiddle[idx];
      return u !== null && l !== null && m && m > 0 ? ((u - l) / m) * 100 : null;
    }
    case 'PRICE_52W_HIGH_PCT': {
      // Strictly trailing high up to bar idx (zero look-ahead)
      const start = Math.max(0, idx - 251);
      let maxH = candle.high;
      for (let k = start; k <= idx; k++) {
        if (snap.candles[k].high > maxH) maxH = snap.candles[k].high;
      }
      return maxH > 0 ? ((candle.close - maxH) / maxH) * 100 : null;
    }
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

function evalRuleAtBar(
  rule: StrategyRule,
  snap: TechnicalSnapshot,
  inst: Instrument,
  idx: number
): boolean {
  const leftCur = getHistoricalValue(snap, inst, rule.leftField, rule.leftPeriod, idx);
  if (leftCur === null) return false;

  if (rule.operator === 'between') {
    return leftCur >= (rule.rightMin ?? 0) && leftCur <= (rule.rightMax ?? 100);
  }

  const rightCur =
    rule.rightType === 'indicator' && rule.rightField
      ? getHistoricalValue(snap, inst, rule.rightField, rule.rightPeriod, idx)
      : (rule.rightValue ?? 0);

  if (rightCur === null) return false;

  if (rule.operator === 'greater_than') return leftCur > rightCur;
  if (rule.operator === 'less_than') return leftCur < rightCur;

  const leftPrev = getHistoricalValue(snap, inst, rule.leftField, rule.leftPeriod, idx - 1);
  const rightPrev =
    rule.rightType === 'indicator' && rule.rightField
      ? getHistoricalValue(snap, inst, rule.rightField, rule.rightPeriod, idx - 1)
      : (rule.rightValue ?? 0);

  if (leftPrev === null || rightPrev === null) return false;
  if (rule.operator === 'crosses_above') return leftPrev <= rightPrev && leftCur > rightCur;
  return leftPrev >= rightPrev && leftCur < rightCur;
}

function evalConditionGroupAtBar(
  group: ConditionGroup,
  snap: TechnicalSnapshot,
  inst: Instrument,
  idx: number
): boolean {
  const mainPassed =
    group.rules.length === 0
      ? true
      : group.logic === 'AND'
        ? group.rules.every((r) => evalRuleAtBar(r, snap, inst, idx))
        : group.rules.some((r) => evalRuleAtBar(r, snap, inst, idx));

  if (group.nestedGroup && group.nestedGroup.rules.length > 0) {
    const nestedPassed =
      group.nestedGroup.logic === 'AND'
        ? group.nestedGroup.rules.every((r) => evalRuleAtBar(r, snap, inst, idx))
        : group.nestedGroup.rules.some((r) => evalRuleAtBar(r, snap, inst, idx));
    return group.logic === 'AND' ? mainPassed && nestedPassed : mainPassed || nestedPassed;
  }

  return mainPassed;
}

function summarizeSegment(label: string, trades: BacktestTrade[]): BacktestSegmentStats {
  if (trades.length === 0) {
    return { label, trades: 0, winRatePct: 0, netPnl: 0, profitFactor: 0, avgR: 0 };
  }
  const wins = trades.filter((t) => t.netPnl > 0);
  const losses = trades.filter((t) => t.netPnl <= 0);
  const grossWin = wins.reduce((acc, t) => acc + t.netPnl, 0);
  const grossLoss = Math.abs(losses.reduce((acc, t) => acc + t.netPnl, 0));
  const netPnl = round2(trades.reduce((acc, t) => acc + t.netPnl, 0));
  const avgR = round2(trades.reduce((acc, t) => acc + t.rMultiple, 0) / trades.length);
  const profitFactor =
    grossLoss > 0 ? round2(grossWin / grossLoss) : grossWin > 0 ? 9.99 : 0;

  return {
    label,
    trades: trades.length,
    winRatePct: round2((wins.length / trades.length) * 100),
    netPnl,
    profitFactor,
    avgR,
  };
}

interface OpenPosition {
  symbol: string;
  entryBarIdx: number;
  entryTime: number;
  entryPrice: number;
  stopLossPrice: number;
  targetPrice: number;
  riskPerShare: number;
  quantity: number;
  entryCharges: number;
  segment: 'In-Sample' | 'Out-of-Sample';
}

export function runHistoricalBacktest(
  strategy: Strategy,
  config: BacktestConfig,
  instruments: Instrument[],
  snapshotsBySymbol: Record<string, TechnicalSnapshot>
): BacktestResult {
  const t0 = performance.now();
  const versionObj =
    strategy.versions.find((v) => v.versionNumber === strategy.activeVersion) ??
    strategy.versions[strategy.versions.length - 1];

  const targetInstruments =
    config.mode === 'single_stock'
      ? instruments.filter((i) => i.symbol === config.symbol)
      : instruments.filter((i) => i.indexes.includes(config.universe));

  const validPairs = targetInstruments
    .map((inst) => ({ inst, snap: snapshotsBySymbol[inst.symbol] }))
    .filter((p): p is { inst: Instrument; snap: TechnicalSnapshot } =>
      Boolean(p.snap && p.snap.candles.length >= 60)
    );

  // Build unified ascending timeline across tested symbols
  const timeSet = new Set<number>();
  const timeIndexBySymbol = new Map<string, Map<number, number>>();

  for (const { inst, snap } of validPairs) {
    const idxMap = new Map<number, number>();
    snap.candles.forEach((c, idx) => {
      timeSet.add(c.time);
      idxMap.set(c.time, idx);
    });
    timeIndexBySymbol.set(inst.symbol, idxMap);
  }

  const timeline = Array.from(timeSet).sort((a, b) => a - b);
  const warmupBars = 55;
  const splitIdx = Math.max(
    warmupBars + 10,
    Math.floor(timeline.length * Math.min(0.85, Math.max(0.5, config.walkForwardTrainRatio)))
  );

  let cash = config.initialCapital;
  let peakEquity = config.initialCapital;
  let maxDrawdownPct = 0;

  const openPositions = new Map<string, OpenPosition>();
  const pendingEntries: {
    symbol: string;
    slPrice: number;
    targetRatio: number;
    segment: 'In-Sample' | 'Out-of-Sample';
  }[] = [];

  const trades: BacktestTrade[] = [];
  const equityCurve: BacktestEquityPoint[] = [];
  const dailyReturns: number[] = [];
  let prevEquity = config.initialCapital;

  const slippageFrac = Math.max(0, config.slippagePct) / 100;
  const sttAndExchangeRate = 0.0012; // ~0.12% delivery STT + NSE/SEBI stamp duty per side

  for (let t = warmupBars; t < timeline.length; t++) {
    const curTime = timeline[t];
    const isFinalBar = t === timeline.length - 1;
    const segment: 'In-Sample' | 'Out-of-Sample' = t < splitIdx ? 'In-Sample' : 'Out-of-Sample';

    // 1. Execute queued entries at bar t OPEN (zero look-ahead from bar t-1 signal)
    while (pendingEntries.length > 0 && openPositions.size < config.maxOpenPositions) {
      const req = pendingEntries.shift()!;
      if (openPositions.has(req.symbol)) continue;
      const pair = validPairs.find((p) => p.inst.symbol === req.symbol);
      if (!pair) continue;
      const barIdx = timeIndexBySymbol.get(req.symbol)?.get(curTime);
      if (barIdx === undefined) continue;

      const bar = pair.snap.candles[barIdx];
      const fillEntry = round2(bar.open * (1 + slippageFrac));
      const sl = round2(Math.min(req.slPrice, fillEntry * 0.985));
      const riskPerShare = fillEntry - sl;
      if (riskPerShare <= 0.25) continue;

      // Mark-to-market equity for position sizing
      let mtmOpen = 0;
      openPositions.forEach((pos) => {
        const pIdx = timeIndexBySymbol.get(pos.symbol)?.get(curTime);
        const pPair = validPairs.find((p) => p.inst.symbol === pos.symbol);
        const px = pIdx !== undefined && pPair ? pPair.snap.candles[pIdx].open : pos.entryPrice;
        mtmOpen += pos.quantity * px;
      });
      const currentEq = cash + mtmOpen;
      const riskBudget = currentEq * (config.riskPercent / 100);
      const qtyByRisk = Math.floor(riskBudget / riskPerShare);
      const maxAffordable = Math.floor(Math.max(0, cash - config.brokeragePerOrder) / (fillEntry * (1 + sttAndExchangeRate)));
      const qty = Math.min(qtyByRisk, maxAffordable);
      if (qty <= 0) continue;

      const entryCharges = round2(qty * fillEntry * sttAndExchangeRate + config.brokeragePerOrder);
      cash -= qty * fillEntry + entryCharges;

      const targetPrice = round2(fillEntry + riskPerShare * req.targetRatio);
      openPositions.set(req.symbol, {
        symbol: req.symbol,
        entryBarIdx: t,
        entryTime: curTime,
        entryPrice: fillEntry,
        stopLossPrice: sl,
        targetPrice,
        riskPerShare,
        quantity: qty,
        entryCharges,
        segment: req.segment,
      });
    }
    pendingEntries.length = 0;

    // 2. Evaluate exits for open positions on bar t
    for (const [sym, pos] of Array.from(openPositions.entries())) {
      const pair = validPairs.find((p) => p.inst.symbol === sym);
      const barIdx = timeIndexBySymbol.get(sym)?.get(curTime);
      if (!pair || barIdx === undefined) continue;

      const bar = pair.snap.candles[barIdx];
      const barsHeld = t - pos.entryBarIdx;
      const hitSL = bar.low <= pos.stopLossPrice;
      const hitTarget = bar.high >= pos.targetPrice;

      let exitReason: BacktestTrade['exitReason'] | null = null;
      let rawExit = bar.close;

      if (hitSL && hitTarget) {
        if (config.conservativeSameBarSlFirst) {
          exitReason = 'Stop-Loss';
          rawExit = Math.min(bar.open, pos.stopLossPrice);
        } else {
          exitReason = 'Target Reached';
          rawExit = Math.max(bar.open, pos.targetPrice);
        }
      } else if (hitSL) {
        exitReason = 'Stop-Loss';
        rawExit = Math.min(bar.open, pos.stopLossPrice);
      } else if (hitTarget) {
        exitReason = 'Target Reached';
        rawExit = Math.max(bar.open, pos.targetPrice);
      } else if (barsHeld >= config.maxHoldingBars) {
        exitReason = 'Max Holding Bars';
        rawExit = bar.close;
      } else if (isFinalBar) {
        exitReason = 'End of Replay';
        rawExit = bar.close;
      }

      if (exitReason) {
        const fillExit = round2(rawExit * (1 - slippageFrac));
        const exitCharges = round2(pos.quantity * fillExit * sttAndExchangeRate + config.brokeragePerOrder);
        const grossPnl = round2((fillExit - pos.entryPrice) * pos.quantity);
        const totalCharges = round2(pos.entryCharges + exitCharges);
        const netPnl = round2(grossPnl - totalCharges);
        const totalRisk = pos.riskPerShare * pos.quantity;
        const rMultiple = totalRisk > 0 ? round2(netPnl / totalRisk) : 0;
        const returnPct = round2(((fillExit - pos.entryPrice) / pos.entryPrice) * 100);

        cash += pos.quantity * fillExit - exitCharges;
        trades.push({
          id: `bt-${sym}-${pos.entryTime}`,
          symbol: sym,
          entryTime: pos.entryTime,
          exitTime: curTime,
          entryPrice: pos.entryPrice,
          exitPrice: fillExit,
          stopLossPrice: pos.stopLossPrice,
          targetPrice: pos.targetPrice,
          quantity: pos.quantity,
          holdingBars: Math.max(1, barsHeld),
          grossPnl,
          chargesAndSlippage: totalCharges,
          netPnl,
          returnPct,
          rMultiple,
          exitReason,
          segment: pos.segment,
        });
        openPositions.delete(sym);
      }
    }

    // 3. Scan for new entry signals at completed bar t close (to enter at t+1 open)
    if (!isFinalBar && openPositions.size < config.maxOpenPositions) {
      for (const { inst, snap } of validPairs) {
        if (openPositions.has(inst.symbol)) continue;
        const barIdx = timeIndexBySymbol.get(inst.symbol)?.get(curTime);
        if (barIdx === undefined || barIdx < 50) continue;

        const matched = evalConditionGroupAtBar(versionObj.config.conditions, snap, inst, barIdx);
        if (!matched) continue;

        const bar = snap.candles[barIdx];
        const atr = snap.series.atr14[barIdx] ?? bar.close * 0.02;
        const slCfg = versionObj.config.stopLoss;
        let slPrice = bar.close - atr * 1.8;

        if (slCfg.method === 'atr') {
          slPrice = bar.close - atr * (slCfg.value || 2);
        } else if (slCfg.method === 'fixed_pct') {
          slPrice = bar.close * (1 - (slCfg.value || 4) / 100);
        } else if (slCfg.method === 'swing_low' || slCfg.method === 'support') {
          const lookbackStart = Math.max(0, barIdx - 12);
          let swingLow = bar.low;
          for (let k = lookbackStart; k <= barIdx; k++) {
            if (snap.candles[k].low < swingLow) swingLow = snap.candles[k].low;
          }
          slPrice = swingLow - atr * 0.35;
        } else if (slCfg.method === 'supertrend') {
          const st = snap.series.supertrend[barIdx];
          if (st !== null && st < bar.close) slPrice = st;
        }

        pendingEntries.push({
          symbol: inst.symbol,
          slPrice: round2(slPrice),
          targetRatio: versionObj.config.target.ratio || 2,
          segment,
        });
      }
    }

    // 4. Record daily mark-to-market equity & drawdown
    let openValue = 0;
    openPositions.forEach((pos) => {
      const pair = validPairs.find((p) => p.inst.symbol === pos.symbol);
      const barIdx = timeIndexBySymbol.get(pos.symbol)?.get(curTime);
      const closePx = barIdx !== undefined && pair ? pair.snap.candles[barIdx].close : pos.entryPrice;
      openValue += pos.quantity * closePx;
    });

    const curEquity = round2(cash + openValue);
    if (curEquity > peakEquity) peakEquity = curEquity;
    const ddPct = peakEquity > 0 ? round2(((curEquity - peakEquity) / peakEquity) * 100) : 0;
    if (Math.abs(ddPct) > maxDrawdownPct) maxDrawdownPct = Math.abs(ddPct);

    if (prevEquity > 0) {
      dailyReturns.push((curEquity - prevEquity) / prevEquity);
    }
    prevEquity = curEquity;

    equityCurve.push({
      time: curTime,
      equity: curEquity,
      drawdownPct: ddPct,
    });
  }

  const finalEquity =
    equityCurve.length > 0 ? equityCurve[equityCurve.length - 1].equity : config.initialCapital;
  const netReturnPct = round2(((finalEquity - config.initialCapital) / config.initialCapital) * 100);

  const elapsedYears = Math.max(
    0.1,
    equityCurve.length > 1
      ? (equityCurve[equityCurve.length - 1].time - equityCurve[0].time) / (365.25 * 86400)
      : 0.5
  );
  const cagrPct =
    finalEquity > 0
      ? round2((Math.pow(finalEquity / config.initialCapital, 1 / elapsedYears) - 1) * 100)
      : -100;

  const winners = trades.filter((t) => t.netPnl > 0);
  const losers = trades.filter((t) => t.netPnl <= 0);
  const grossWin = winners.reduce((a, t) => a + t.netPnl, 0);
  const grossLoss = Math.abs(losers.reduce((a, t) => a + t.netPnl, 0));
  const profitFactor = grossLoss > 0 ? round2(grossWin / grossLoss) : grossWin > 0 ? 9.99 : 0;
  const winRatePct = trades.length > 0 ? round2((winners.length / trades.length) * 100) : 0;
  const expectancyINR =
    trades.length > 0 ? round2(trades.reduce((a, t) => a + t.netPnl, 0) / trades.length) : 0;
  const avgRMultiple =
    trades.length > 0 ? round2(trades.reduce((a, t) => a + t.rMultiple, 0) / trades.length) : 0;
  const avgHoldingBars =
    trades.length > 0
      ? round2(trades.reduce((a, t) => a + t.holdingBars, 0) / trades.length)
      : 0;

  // Annualized Sharpe Ratio (risk-free ~6% India T-Bill / 252 trading days)
  let sharpeRatio = 0;
  if (dailyReturns.length > 5) {
    const rfDaily = 0.06 / 252;
    const excess = dailyReturns.map((r) => r - rfDaily);
    const mean = excess.reduce((a, b) => a + b, 0) / excess.length;
    const variance =
      excess.reduce((acc, r) => acc + Math.pow(r - mean, 2), 0) / Math.max(1, excess.length - 1);
    const std = Math.sqrt(variance);
    sharpeRatio = std > 0 ? round2((mean / std) * Math.sqrt(252)) : 0;
  }

  const inSampleTrades = trades.filter((t) => t.segment === 'In-Sample');
  const outOfSampleTrades = trades.filter((t) => t.segment === 'Out-of-Sample');

  return {
    id: `bt-run-${Date.now()}`,
    ranAtUtc: new Date().toISOString(),
    strategyName: strategy.name,
    strategyVersion: versionObj.versionNumber,
    config,
    symbolsTested: validPairs.length,
    finalEquity,
    netReturnPct,
    cagrPct,
    maxDrawdownPct: round2(maxDrawdownPct),
    winRatePct,
    profitFactor,
    expectancyINR,
    avgRMultiple,
    sharpeRatio,
    avgHoldingBars,
    totalTrades: trades.length,
    winningTrades: winners.length,
    losingTrades: losers.length,
    equityCurve,
    trades: [...trades].reverse(),
    walkForward: {
      inSample: summarizeSegment(`In-Sample (${Math.round(config.walkForwardTrainRatio * 100)}%)`, inSampleTrades),
      outOfSample: summarizeSegment(`Out-of-Sample (${Math.round((1 - config.walkForwardTrainRatio) * 100)}%)`, outOfSampleTrades),
    },
    durationMs: Math.max(4, Math.round(performance.now() - t0)),
  };
}
