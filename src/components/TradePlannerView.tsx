import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Calculator, CheckCircle2, LineChart, RotateCcw, Save, Trash2 } from 'lucide-react';
import { loadPageState, savePageState } from '../engine/pageState';
import { calculateTradePlanMetrics, formatINR, formatIST } from '../engine/risk';
import { TradeForgeStore } from '../store/useTradeForgeStore';
import { Timeframe, TradePlan, TradeSetupStatus } from '../types/tradeforge';
import {
  PayoffCalculatorValues,
  PositionPayoffCalculatorModal,
} from './PositionPayoffCalculatorModal';

const LIFECYCLE_STATUSES: TradeSetupStatus[] = [
  'Detected',
  'Under Research',
  'Watchlisted',
  'Waiting for Entry',
  'Entry Triggered',
  'Tracking',
  'Target 1 Reached',
  'Target 2 Reached',
  'Target 3 Reached',
  'Stop-Loss Triggered',
  'Invalidated',
  'Expired',
  'Closed',
  'Archived',
];

interface TradePlannerViewProps {
  store: TradeForgeStore;
  initialSymbol?: string;
  initialStrategyName?: string;
  onInspectChart: (symbol: string) => void;
  onLaunchPaperTrade?: () => void;
}

export function TradePlannerView({
  store,
  initialSymbol,
  initialStrategyName,
  onInspectChart,
  onLaunchPaperTrade,
}: TradePlannerViewProps) {
  const {
    instruments,
    dailySnapshotsBySymbol,
    riskDefaults,
    tradePlans,
    saveTradePlan,
    updateTradePlanStatus,
    deleteTradePlan,
    openPaperTradeFromPlan,
    notify,
  } = store;

  const generalDefaults = store.workspaceDefaults.general;
  const fallbackSymbol = instruments.some((i) => i.symbol === generalDefaults.defaultSymbol)
    ? generalDefaults.defaultSymbol
    : instruments[0]?.symbol || 'RELIANCE';

  const savedPlanner = useMemo(
    () =>
      loadPageState<{
        symbol: string;
        direction: 'bullish' | 'bearish';
        timeframe: Timeframe;
        strategyName: string;
        entryMethod: string;
        stopLossMethod: string;
        targetMethod: string;
        virtualCapital: number;
        riskPercent: number;
        slippagePct: number;
      }>('trade-planner', {
        symbol: fallbackSymbol,
        direction: 'bullish',
        timeframe: generalDefaults.plannerTimeframe,
        strategyName: 'Swing Momentum Breakout',
        entryMethod: generalDefaults.plannerEntryMethod,
        stopLossMethod: generalDefaults.plannerStopLossMethod,
        targetMethod: generalDefaults.plannerTargetMethod,
        virtualCapital: riskDefaults.virtualCapital,
        riskPercent: riskDefaults.riskPercent,
        slippagePct: riskDefaults.slippagePct,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [symbol, setSymbol] = useState(
    initialSymbol ||
      (instruments.some((i) => i.symbol === savedPlanner.symbol)
        ? savedPlanner.symbol
        : fallbackSymbol)
  );
  const [direction, setDirection] = useState<'bullish' | 'bearish'>(() => savedPlanner.direction);
  const [timeframe, setTimeframe] = useState<Timeframe>(() => savedPlanner.timeframe);
  const [strategyName, setStrategyName] = useState(
    initialStrategyName || savedPlanner.strategyName || 'Swing Momentum Breakout'
  );
  const [entryMethod, setEntryMethod] = useState(() => savedPlanner.entryMethod);
  const [stopLossMethod, setStopLossMethod] = useState(() => savedPlanner.stopLossMethod);
  const [targetMethod, setTargetMethod] = useState(() => savedPlanner.targetMethod);

  const [virtualCapital, setVirtualCapital] = useState(() => savedPlanner.virtualCapital);
  const [riskPercent, setRiskPercent] = useState(() => savedPlanner.riskPercent);
  const [slippagePct, setSlippagePct] = useState(() => savedPlanner.slippagePct);

  useEffect(() => {
    savePageState('trade-planner', {
      symbol,
      direction,
      timeframe,
      strategyName,
      entryMethod,
      stopLossMethod,
      targetMethod,
      virtualCapital,
      riskPercent,
      slippagePct,
    });
  }, [
    symbol,
    direction,
    timeframe,
    strategyName,
    entryMethod,
    stopLossMethod,
    targetMethod,
    virtualCapital,
    riskPercent,
    slippagePct,
  ]);

  const [calculatedEntry, setCalculatedEntry] = useState(0);
  const [entryPrice, setEntryPrice] = useState(0);
  const [calculatedStopLoss, setCalculatedStopLoss] = useState(0);
  const [stopLossPrice, setStopLossPrice] = useState(0);
  const [t1Price, setT1Price] = useState(0);
  const [t2Price, setT2Price] = useState(0);
  const [t3Price, setT3Price] = useState(0);

  const [explanation, setExplanation] = useState('');
  const [invalidationCondition, setInvalidationCondition] = useState('');
  const [payoffModalState, setPayoffModalState] = useState<{
    isOpen: boolean;
    symbol: string;
    sourceLabel?: string;
    initialValues: PayoffCalculatorValues;
  } | null>(null);
  const skipNextRecomputeRef = useRef(false);

  useEffect(() => {
    if (initialSymbol) setSymbol(initialSymbol);
  }, [initialSymbol]);

  useEffect(() => {
    if (initialStrategyName) setStrategyName(initialStrategyName);
  }, [initialStrategyName]);

  const snap = dailySnapshotsBySymbol[symbol];

  const recomputeSuggestedLevels = (
    targetDir: 'bullish' | 'bearish',
    eMethod: string,
    slMeth: string
  ) => {
    if (!snap) return;
    const atr = snap.atr14 ?? snap.close * 0.02;

    let entry = snap.close;
    if (eMethod === 'Confirmed breakout level') {
      entry = snap.resistanceLevels[0]?.price ?? Math.round(snap.close * 1.005 * 100) / 100;
    } else if (eMethod === 'Moving average pullback' && snap.ema20) {
      entry = snap.ema20;
    } else if (eMethod === 'Support bounce' && snap.supportLevels[0]) {
      entry = snap.supportLevels[0].price;
    }
    entry = Math.round(entry * 100) / 100;

    let sl =
      targetDir === 'bullish'
        ? entry - atr * riskDefaults.atrMultiplier
        : entry + atr * riskDefaults.atrMultiplier;

    if (slMeth === 'Fixed percentage (3%)') {
      sl = targetDir === 'bullish' ? entry * 0.97 : entry * 1.03;
    } else if (slMeth === 'Recent confirmed swing low' && targetDir === 'bullish') {
      sl = Math.min(entry * 0.985, snap.swingLow - atr * 0.35);
    } else if (slMeth === 'Recent confirmed swing high' && targetDir === 'bearish') {
      sl = Math.max(entry * 1.015, snap.swingHigh + atr * 0.35);
    } else if (slMeth === 'Support / Resistance based') {
      sl =
        targetDir === 'bullish'
          ? (snap.supportLevels[0]?.price ?? entry * 0.97) - atr * 0.2
          : (snap.resistanceLevels[0]?.price ?? entry * 1.03) + atr * 0.2;
    } else if (slMeth === 'Supertrend based' && snap.supertrend) {
      sl =
        targetDir === 'bullish'
          ? Math.min(entry * 0.985, snap.supertrend)
          : Math.max(entry * 1.015, snap.supertrend);
    }
    sl = Math.round(sl * 100) / 100;

    const risk = Math.max(1, Math.abs(entry - sl));
    const sign = targetDir === 'bullish' ? 1 : -1;
    const r = Math.max(1.5, riskDefaults.minRiskReward);

    setCalculatedEntry(entry);
    setEntryPrice(entry);
    setCalculatedStopLoss(sl);
    setStopLossPrice(sl);
    setT1Price(Math.round((entry + sign * risk * r) * 100) / 100);
    setT2Price(Math.round((entry + sign * risk * (r + 1)) * 100) / 100);
    setT3Price(Math.round((entry + sign * risk * (r + 2)) * 100) / 100);
    setInvalidationCondition(
      targetDir === 'bullish'
        ? `Completed ${timeframe} close below ₹${sl.toFixed(2)} invalidates bullish setup.`
        : `Completed ${timeframe} close above ₹${sl.toFixed(2)} invalidates bearish setup.`
    );
  };

  useEffect(() => {
    if (skipNextRecomputeRef.current) {
      skipNextRecomputeRef.current = false;
      return;
    }
    recomputeSuggestedLevels(direction, entryMethod, stopLossMethod);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, direction, entryMethod, stopLossMethod]);

  const openDraftPayoffCalculator = () => {
    setPayoffModalState({
      isOpen: true,
      symbol,
      sourceLabel: 'Active Trade Draft',
      initialValues: {
        direction,
        entryPrice,
        stopLossPrice,
        t1Price,
        t2Price,
        t3Price,
        virtualCapital,
        riskPercent,
        slippagePct,
      },
    });
  };

  const openSavedPlanPayoffCalculator = (plan: TradePlan) => {
    setPayoffModalState({
      isOpen: true,
      symbol: plan.symbol,
      sourceLabel: `Saved Plan · ${plan.strategyName}`,
      initialValues: {
        direction: plan.direction,
        entryPrice: plan.entryPrice,
        stopLossPrice: plan.stopLossPrice,
        t1Price: plan.targets[0]?.price ?? plan.entryPrice,
        t2Price: plan.targets[1]?.price ?? plan.targets[0]?.price ?? plan.entryPrice,
        t3Price: plan.targets[2]?.price ?? plan.targets[1]?.price ?? plan.entryPrice,
        virtualCapital: plan.virtualCapital,
        riskPercent: plan.riskPercent,
        slippagePct,
      },
    });
  };

  const handleApplyPayoffValues = (values: PayoffCalculatorValues) => {
    const targetSymbol = payoffModalState?.symbol || symbol;
    if (targetSymbol !== symbol || values.direction !== direction) {
      skipNextRecomputeRef.current = true;
    }
    setSymbol(targetSymbol);
    setDirection(values.direction);
    setEntryPrice(values.entryPrice);
    setStopLossPrice(values.stopLossPrice);
    setT1Price(values.t1Price);
    setT2Price(values.t2Price);
    setT3Price(values.t3Price);
    setVirtualCapital(values.virtualCapital);
    setRiskPercent(values.riskPercent);
    setSlippagePct(values.slippagePct);
    setInvalidationCondition(
      values.direction === 'bullish'
        ? `Completed ${timeframe} close below ₹${values.stopLossPrice.toFixed(2)} invalidates bullish setup.`
        : `Completed ${timeframe} close above ₹${values.stopLossPrice.toFixed(2)} invalidates bearish setup.`
    );
    notify(`Applied payoff levels & sizing for ${targetSymbol} to Trade Planner.`, 'success');
  };

  const calc = useMemo(
    () =>
      calculateTradePlanMetrics({
        direction,
        entryPrice,
        stopLossPrice,
        target1Price: t1Price,
        target2Price: t2Price,
        target3Price: t3Price,
        virtualCapital,
        riskPercent,
        slippagePct,
      }),
    [
      direction,
      entryPrice,
      stopLossPrice,
      t1Price,
      t2Price,
      t3Price,
      virtualCapital,
      riskPercent,
      slippagePct,
    ]
  );

  const handleSavePlan = () => {
    if (!calc.isValid) {
      notify(calc.validationErrors[0], 'danger');
      return;
    }
    const now = new Date().toISOString();
    const plan: TradePlan = {
      id: `plan-${Date.now()}`,
      symbol,
      direction,
      timeframe,
      strategyName: strategyName.trim() || 'Manual Setup',
      status: 'Waiting for Entry',
      entryMethod,
      stopLossMethod,
      targetMethod,
      calculatedEntry,
      entryPrice,
      calculatedStopLoss,
      stopLossPrice,
      targets: calc.targets,
      virtualCapital,
      riskPercent,
      positionSize: calc.positionSize,
      capitalRequired: calc.capitalRequired,
      potentialRiskAmount: calc.potentialRiskAmount,
      estimatedChargesAndSlippage: calc.estimatedChargesAndSlippage,
      explanation: explanation.trim() || `${direction} research plan structured on ${timeframe}.`,
      invalidationCondition: invalidationCondition.trim(),
      createdAtUtc: now,
      updatedAtUtc: now,
      events: [
        {
          timestampUtc: now,
          fromStatus: null,
          toStatus: 'Waiting for Entry',
          note: `Saved ${direction} plan (Entry ${formatINR(entryPrice)}, SL ${formatINR(stopLossPrice)}).`,
        },
      ],
    };
    saveTradePlan(plan);
  };

  const hasOverrides =
    Math.abs(entryPrice - calculatedEntry) > 0.01 ||
    Math.abs(stopLossPrice - calculatedStopLoss) > 0.01;

  return (
    <div className="space-y-6">
      {/* Important Risk Disclaimer */}
      <div className="rounded-xl border border-line bg-warning-soft/70 px-4 py-3 flex items-start gap-2.5 text-xs text-warning-ink">
        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
        <span>
          <strong>Research &amp; Position-Sizing Calculator Only</strong> — Actual losses may exceed
          calculated stop-loss risk due to overnight gaps, slippage, circuit limits, and liquidity.
          TradeForge never places live orders; execute manually on Groww after verifying live prices.
        </span>
      </div>

      {/* Calculator Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-7 rounded-xl border border-line bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-ink">
                Trade Setup &amp; Stop-Loss Calculator
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Preserves original calculated levels alongside manual overrides · Plots directly on Stock Research chart
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openDraftPayoffCalculator}
                className="h-8 px-3 rounded-lg border border-primary bg-primary-soft text-xs font-semibold text-primary hover:opacity-90 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Calculator className="h-3.5 w-3.5" /> Payoff Calculator
              </button>
              <button
                type="button"
                onClick={() => recomputeSuggestedLevels(direction, entryMethod, stopLossMethod)}
                className="h-8 px-2.5 rounded-lg border border-line bg-surface-secondary text-xs text-ink flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset to Calculated
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">NSE Symbol</label>
              <select
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 font-semibold text-ink"
              >
                {instruments.map((i) => (
                  <option key={i.symbol} value={i.symbol}>
                    {i.symbol} ({formatINR(dailySnapshotsBySymbol[i.symbol]?.close)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Setup Direction</label>
              <div className="inline-flex w-full h-9 rounded-lg bg-surface-secondary border border-line p-0.5">
                <button
                  type="button"
                  onClick={() => setDirection('bullish')}
                  className={`flex-1 rounded-md text-xs font-semibold cursor-pointer ${
                    direction === 'bullish' ? 'bg-success-soft text-success' : 'text-ink-muted'
                  }`}
                >
                  Bullish (Long)
                </button>
                <button
                  type="button"
                  onClick={() => setDirection('bearish')}
                  className={`flex-1 rounded-md text-xs font-semibold cursor-pointer ${
                    direction === 'bearish' ? 'bg-danger-soft text-danger-ink' : 'text-ink-muted'
                  }`}
                >
                  Bearish (Short)
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Timeframe</label>
              <select
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value as Timeframe)}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 text-ink"
              >
                <option value="15m">15 Minutes</option>
                <option value="1H">1 Hour</option>
                <option value="1D">Daily (1D)</option>
                <option value="1W">Weekly (1W)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Entry Method</label>
              <select
                value={entryMethod}
                onChange={(e) => setEntryMethod(e.target.value)}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2 text-ink"
              >
                <option>Current available price</option>
                <option>Confirmed breakout level</option>
                <option>Moving average pullback</option>
                <option>Support bounce</option>
                <option>Manual entry</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Stop-Loss Method</label>
              <select
                value={stopLossMethod}
                onChange={(e) => setStopLossMethod(e.target.value)}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2 text-ink"
              >
                <option>Recent confirmed swing low</option>
                <option>Recent confirmed swing high</option>
                <option>ATR-based (2x ATR)</option>
                <option>Support / Resistance based</option>
                <option>Supertrend based</option>
                <option>Fixed percentage (3%)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Target Method</label>
              <select
                value={targetMethod}
                onChange={(e) => setTargetMethod(e.target.value)}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2 text-ink"
              >
                <option>Fixed Risk/Reward Ratio</option>
                <option>Resistance / Support Levels</option>
                <option>ATR Multiples</option>
                <option>Manual Targets</option>
              </select>
            </div>
          </div>

          {/* Price Levels */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-line text-xs">
            <PriceInput label="Entry (₹)" value={entryPrice} onChange={setEntryPrice} />
            <PriceInput label="Stop-Loss (₹)" value={stopLossPrice} onChange={setStopLossPrice} />
            <PriceInput label="Target 1 (₹)" value={t1Price} onChange={setT1Price} />
            <PriceInput label="Target 2 (₹)" value={t2Price} onChange={setT2Price} />
            <PriceInput label="Target 3 (₹)" value={t3Price} onChange={setT3Price} />
          </div>

          {hasOverrides && (
            <div className="text-[11px] font-mono tabular-nums text-ink-muted bg-surface-secondary/60 rounded-lg px-3 py-2">
              Original calculated reference preserved: Entry {formatINR(calculatedEntry)} · SL{' '}
              {formatINR(calculatedStopLoss)}
            </div>
          )}

          {/* Capital & Risk Assumptions */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-line text-xs">
            <PriceInput
              label="Virtual Capital (₹)"
              value={virtualCapital}
              onChange={setVirtualCapital}
              step={5000}
            />
            <PriceInput
              label="Risk Per Trade (%)"
              value={riskPercent}
              onChange={setRiskPercent}
              step={0.25}
            />
            <PriceInput
              label="Slippage Assumption (%)"
              value={slippagePct}
              onChange={setSlippagePct}
              step={0.05}
            />
          </div>

          {/* Notes & Strategy Tag */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Strategy Reference</label>
              <input
                type="text"
                value={strategyName}
                onChange={(e) => setStrategyName(e.target.value)}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-3 text-ink"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Invalidation Condition</label>
              <input
                type="text"
                value={invalidationCondition}
                onChange={(e) => setInvalidationCondition(e.target.value)}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-3 text-ink"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Setup Explanation</label>
              <input
                type="text"
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder="Key confluence, volume confirmation, or sector relative strength..."
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-3 text-ink"
              />
            </div>
          </div>
        </section>

        {/* Calculated Risk/Reward Output Panel */}
        <section className="xl:col-span-5 rounded-xl border border-line bg-surface p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">Risk &amp; Position-Sizing Summary</h2>
              {calc.isValid ? (
                <span className="text-xs font-medium text-success flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Validated
                </span>
              ) : (
                <span className="text-xs font-medium text-danger-ink">Check Levels</span>
              )}
            </div>

            {!calc.isValid && (
              <div className="rounded-lg bg-danger-soft/75 border border-line p-3 text-xs text-danger-ink space-y-1">
                {calc.validationErrors.map((err) => (
                  <div key={err}>• {err}</div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <SummaryTile label="Est. Position Size" value={`${calc.positionSize} shares`} accent="primary" />
              <SummaryTile label="Capital Required" value={formatINR(calc.capitalRequired)} />
              <SummaryTile
                label="Stop-Loss Distance"
                value={`${formatINR(calc.riskPerShare)} (${calc.stopLossPct.toFixed(2)}%)`}
                accent="danger"
              />
              <SummaryTile
                label="Planned Risk Budget"
                value={formatINR(calc.potentialRiskAmount)}
                accent="danger"
              />
              <SummaryTile
                label="Est. Charges & Slippage"
                value={formatINR(calc.estimatedChargesAndSlippage)}
              />
              <SummaryTile
                label="Target 1 R:R Ratio"
                value={`1 : ${calc.targets[0]?.rrRatio.toFixed(2) ?? '0'}`}
                accent="success"
              />
            </div>

            <div className="border-t border-line pt-3 space-y-2">
              <div className="text-xs font-semibold text-ink">Target Ladder</div>
              {calc.targets.map((t) => (
                <div
                  key={t.index}
                  className="rounded-lg bg-surface-secondary/50 border border-line px-3 py-2 flex items-center justify-between text-xs font-mono tabular-nums"
                >
                  <span className="font-sans font-medium text-ink">Target {t.index}</span>
                  <span className="font-semibold text-success">{formatINR(t.price)}</span>
                  <span className="text-ink-muted">R:R 1:{t.rrRatio.toFixed(2)}</span>
                  <span className="text-success">+{formatINR(t.rewardAmount, 0)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-line flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onInspectChart(symbol)}
              className="h-9 px-3 rounded-lg border border-line bg-surface-secondary hover:text-primary text-xs font-medium text-ink flex items-center gap-1.5 cursor-pointer"
            >
              <LineChart className="h-3.5 w-3.5" /> Inspect Chart
            </button>
            <button
              type="button"
              onClick={handleSavePlan}
              disabled={!calc.isValid}
              className="h-9 px-4 rounded-lg bg-primary text-white text-xs font-semibold flex items-center gap-1.5 hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" /> Save Research Plan
            </button>
          </div>
        </section>
      </div>

      {/* Saved Trade Plans & Lifecycle Tracker */}
      <section className="rounded-xl border border-line bg-surface overflow-hidden">
        <div className="px-5 py-4 border-b border-line flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-ink">
              Saved Trade Research Plans &amp; Lifecycle ({tradePlans.length})
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Status transitions track research monitoring only — &ldquo;Entry Triggered&rdquo; does not imply a real broker order was executed.
            </p>
          </div>
        </div>

        <div className="divide-y divide-line">
          {tradePlans.length === 0 ? (
            <div className="p-8 text-center text-xs text-ink-muted">
              No saved trade plans yet. Structure and save a plan above to plot Entry/SL/Target lines on the chart.
            </div>
          ) : (
            tradePlans.map((plan) => (
              <div key={plan.id} className="p-5 space-y-3 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onInspectChart(plan.symbol)}
                        className="text-sm font-bold text-ink hover:text-primary cursor-pointer"
                      >
                        {plan.symbol}
                      </button>
                      <span
                        className={`font-semibold capitalize ${
                          plan.direction === 'bullish' ? 'text-success' : 'text-danger-ink'
                        }`}
                      >
                        {plan.direction}
                      </span>
                      <span className="text-ink-muted">· {plan.strategyName}</span>
                      <span className="text-ink-muted font-mono">· {plan.timeframe}</span>
                    </div>
                    <div className="mt-1 font-mono tabular-nums text-ink-muted">
                      Entry <strong className="text-ink">{formatINR(plan.entryPrice)}</strong> · SL{' '}
                      <strong className="text-danger-ink">{formatINR(plan.stopLossPrice)}</strong> · T1{' '}
                      <strong className="text-success">{formatINR(plan.targets[0]?.price)}</strong> · Qty{' '}
                      <strong className="text-ink">{plan.positionSize}</strong> · Risk{' '}
                      <strong className="text-ink">{formatINR(plan.potentialRiskAmount)}</strong>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openSavedPlanPayoffCalculator(plan)}
                      className="h-8 px-2.5 rounded-lg border border-line bg-surface-secondary hover:border-primary hover:text-primary text-xs font-medium text-ink flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Calculator className="h-3.5 w-3.5" /> Payoff
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        openPaperTradeFromPlan(plan);
                        onLaunchPaperTrade?.();
                      }}
                      className="h-8 px-2.5 rounded-lg border border-primary bg-primary-soft text-primary text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap"
                    >
                      Paper Trade
                    </button>
                    <select
                      aria-label={`Lifecycle status for ${plan.symbol}`}
                      value={plan.status}
                      onChange={(e) =>
                        updateTradePlanStatus(
                          plan.id,
                          e.target.value as TradeSetupStatus,
                          `Manually updated lifecycle state to ${e.target.value}`
                        )
                      }
                      className="h-8 rounded-lg bg-surface-secondary border border-line px-2.5 text-xs font-medium text-ink"
                    >
                      {LIFECYCLE_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => deleteTradePlan(plan.id)}
                      aria-label="Delete trade plan"
                      className="h-8 w-8 rounded-lg border border-line hover:bg-danger-soft text-danger-ink flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="text-[11px] text-ink-muted flex flex-wrap items-center justify-between gap-2">
                  <span>{plan.invalidationCondition}</span>
                  <span className="font-mono">
                    Latest event: {plan.events[0]?.toStatus} · {formatIST(plan.updatedAtUtc)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {payoffModalState && (
        <PositionPayoffCalculatorModal
          isOpen={payoffModalState.isOpen}
          symbol={payoffModalState.symbol}
          companyName={instruments.find((i) => i.symbol === payoffModalState.symbol)?.companyName}
          ltp={dailySnapshotsBySymbol[payoffModalState.symbol]?.close}
          atr14={dailySnapshotsBySymbol[payoffModalState.symbol]?.atr14}
          initialValues={payoffModalState.initialValues}
          sourceLabel={payoffModalState.sourceLabel}
          onApply={handleApplyPayoffValues}
          onClose={() => setPayoffModalState(null)}
        />
      )}
    </div>
  );
}

function PriceInput({
  label,
  value,
  onChange,
  step = 0.5,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  step?: number;
}) {
  return (
    <div>
      <label className="block text-[11px] font-medium text-ink-muted mb-1">{label}</label>
      <input
        type="number"
        step={step}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 font-mono tabular-nums text-ink"
      />
    </div>
  );
}

function SummaryTile({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: 'primary' | 'success' | 'danger';
}) {
  return (
    <div className="rounded-lg bg-surface-secondary/50 border border-line p-3">
      <div className="text-[11px] text-ink-muted">{label}</div>
      <div
        className={`mt-1 text-sm font-bold font-mono tabular-nums ${
          accent === 'primary'
            ? 'text-primary'
            : accent === 'success'
              ? 'text-success'
              : accent === 'danger'
                ? 'text-danger-ink'
                : 'text-ink'
        }`}
      >
        {value}
      </div>
    </div>
  );
}
