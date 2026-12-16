import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Check,
  RotateCcw,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { calculateTradePlanMetrics, formatINR } from '../engine/risk';

export interface PayoffCalculatorValues {
  direction: 'bullish' | 'bearish';
  entryPrice: number;
  stopLossPrice: number;
  t1Price: number;
  t2Price: number;
  t3Price: number;
  virtualCapital: number;
  riskPercent: number;
  slippagePct: number;
}

interface PositionPayoffCalculatorModalProps {
  isOpen: boolean;
  symbol: string;
  companyName?: string;
  ltp?: number;
  atr14?: number | null;
  initialValues: PayoffCalculatorValues;
  sourceLabel?: string;
  onApply: (values: PayoffCalculatorValues) => void;
  onClose: () => void;
}

type RiskInputMode = 'percent' | 'fixed';

const RISK_PCT_PRESETS = [0.5, 1, 1.5, 2, 3];
const FIXED_RISK_PRESETS = [1000, 2500, 5000, 10000];
const CAPITAL_PRESETS = [50000, 100000, 250000, 500000, 1000000];
const RR_PRESETS = [1.5, 2, 2.5, 3, 4];

const SCALE_PRESETS: Array<{ label: string; split: [number, number, number] }> = [
  { label: 'All at T1', split: [100, 0, 0] },
  { label: '50 / 30 / 20', split: [50, 30, 20] },
  { label: '34 / 33 / 33', split: [34, 33, 33] },
  { label: '25 / 25 / 50', split: [25, 25, 50] },
];

const round2 = (n: number) => Math.round(n * 100) / 100;

export function PositionPayoffCalculatorModal({
  isOpen,
  symbol,
  companyName,
  ltp,
  atr14,
  initialValues,
  sourceLabel,
  onApply,
  onClose,
}: PositionPayoffCalculatorModalProps) {
  const [direction, setDirection] = useState<'bullish' | 'bearish'>(initialValues.direction);
  const [entryPrice, setEntryPrice] = useState<number>(initialValues.entryPrice);
  const [stopLossPrice, setStopLossPrice] = useState<number>(initialValues.stopLossPrice);
  const [t1Price, setT1Price] = useState<number>(initialValues.t1Price);
  const [t2Price, setT2Price] = useState<number>(initialValues.t2Price);
  const [t3Price, setT3Price] = useState<number>(initialValues.t3Price);

  const [virtualCapital, setVirtualCapital] = useState<number>(initialValues.virtualCapital);
  const [riskMode, setRiskMode] = useState<RiskInputMode>('percent');
  const [riskPercent, setRiskPercent] = useState<number>(initialValues.riskPercent);
  const [fixedRiskAmount, setFixedRiskAmount] = useState<number>(
    Math.max(100, Math.round((initialValues.virtualCapital * initialValues.riskPercent) / 100))
  );
  const [maxAllocationPct, setMaxAllocationPct] = useState<number>(100);
  const [slippagePct, setSlippagePct] = useState<number>(initialValues.slippagePct);
  const [deductCharges, setDeductCharges] = useState<boolean>(true);

  const [scaleSplit, setScaleSplit] = useState<[number, number, number]>([50, 30, 20]);
  const [winRatePct, setWinRatePct] = useState<number>(45);
  const [simulatedPrice, setSimulatedPrice] = useState<number>(initialValues.t1Price || initialValues.entryPrice);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);

  // Sync draft state whenever modal opens or initialValues source changes
  useEffect(() => {
    if (!isOpen) return;
    setDirection(initialValues.direction);
    setEntryPrice(initialValues.entryPrice);
    setStopLossPrice(initialValues.stopLossPrice);
    setT1Price(initialValues.t1Price);
    setT2Price(initialValues.t2Price);
    setT3Price(initialValues.t3Price);
    setVirtualCapital(initialValues.virtualCapital);
    setRiskPercent(initialValues.riskPercent);
    setFixedRiskAmount(
      Math.max(100, Math.round((initialValues.virtualCapital * initialValues.riskPercent) / 100))
    );
    setSlippagePct(initialValues.slippagePct);
    setSimulatedPrice(initialValues.t1Price || initialValues.entryPrice);
  }, [isOpen, initialValues]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const effectiveRiskPercent = useMemo(() => {
    if (riskMode === 'percent') return Math.max(0.05, Math.min(25, riskPercent || 0));
    if (virtualCapital <= 0) return 0;
    return round2(Math.max(0.05, Math.min(25, (fixedRiskAmount / virtualCapital) * 100)));
  }, [riskMode, riskPercent, fixedRiskAmount, virtualCapital]);

  const baseCalc = useMemo(
    () =>
      calculateTradePlanMetrics({
        direction,
        entryPrice,
        stopLossPrice,
        target1Price: t1Price,
        target2Price: t2Price,
        target3Price: t3Price,
        virtualCapital,
        riskPercent: effectiveRiskPercent,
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
      effectiveRiskPercent,
      slippagePct,
    ]
  );

  // Apply optional max single-trade capital allocation cap
  const sizing = useMemo(() => {
    const riskPerShare = baseCalc.riskPerShare;
    const targetRiskBudget =
      riskMode === 'percent' ? (virtualCapital * effectiveRiskPercent) / 100 : fixedRiskAmount;
    const rawQtyByRisk = riskPerShare > 0 ? Math.floor(targetRiskBudget / riskPerShare) : 0;
    const allocatableCapital = (virtualCapital * Math.max(5, Math.min(100, maxAllocationPct))) / 100;
    const maxQtyByAllocation = entryPrice > 0 ? Math.floor(allocatableCapital / entryPrice) : 0;
    const positionSize = Math.max(0, Math.min(rawQtyByRisk, maxQtyByAllocation));
    const isCapitalCapped = rawQtyByRisk > maxQtyByAllocation && maxQtyByAllocation >= 0;

    const capitalRequired = round2(positionSize * entryPrice);
    const capitalUtilizationPct =
      virtualCapital > 0 ? round2((capitalRequired / virtualCapital) * 100) : 0;
    const actualRiskAmount = round2(positionSize * riskPerShare);
    const actualRiskPct = virtualCapital > 0 ? round2((actualRiskAmount / virtualCapital) * 100) : 0;

    // Conservative NSE statutory + slippage cost matching engine/risk.ts
    const turnover = capitalRequired * 2;
    const chargesAndSlippage = round2(
      turnover * (0.0022 + Math.max(0, slippagePct) / 100) + (positionSize > 0 ? 40 : 0)
    );
    const activeCharges = deductCharges ? chargesAndSlippage : 0;
    const chargesPerShare = positionSize > 0 ? activeCharges / positionSize : 0;
    const sign = direction === 'bullish' ? 1 : -1;
    const breakevenPrice = round2(entryPrice + sign * chargesPerShare);

    const pnlAtPrice = (price: number) => {
      const gross = round2(positionSize * (direction === 'bullish' ? price - entryPrice : entryPrice - price));
      const net = round2(gross - activeCharges);
      const rMultiple = actualRiskAmount > 0 ? round2(net / actualRiskAmount) : 0;
      const movePct = entryPrice > 0 ? round2(((price - entryPrice) / entryPrice) * 100) : 0;
      const capitalImpactPct = virtualCapital > 0 ? round2((net / virtualCapital) * 100) : 0;
      return { gross, net, rMultiple, movePct, capitalImpactPct };
    };

    // Normalized scale-out shares summing to exact positionSize
    const splitSum = scaleSplit[0] + scaleSplit[1] + scaleSplit[2] || 100;
    const w1 = scaleSplit[0] / splitSum;
    const w2 = scaleSplit[1] / splitSum;
    const q1 = Math.round(positionSize * w1);
    const q2 = Math.min(positionSize - q1, Math.round(positionSize * w2));
    const q3 = Math.max(0, positionSize - q1 - q2);

    const targetRows = [
      { label: 'Target 1', price: t1Price, weightPct: round2(w1 * 100), shares: q1 },
      { label: 'Target 2', price: t2Price, weightPct: round2(w2 * 100), shares: q2 },
      { label: 'Target 3', price: t3Price, weightPct: round2((1 - w1 - w2) * 100), shares: q3 },
    ].map((row) => {
      const fullStats = pnlAtPrice(row.price);
      const rewardPerShare = direction === 'bullish' ? row.price - entryPrice : entryPrice - row.price;
      const rrGross = riskPerShare > 0 ? round2(rewardPerShare / riskPerShare) : 0;
      const partialGross = round2(row.shares * rewardPerShare);
      return {
        ...row,
        rrGross,
        partialGross,
        fullGross: fullStats.gross,
        fullNet: fullStats.net,
        movePct: fullStats.movePct,
      };
    });

    const blendedExitPrice =
      positionSize > 0
        ? round2((q1 * t1Price + q2 * t2Price + q3 * t3Price) / positionSize)
        : t1Price;
    const blendedGrossPnl = round2(targetRows.reduce((acc, r) => acc + r.partialGross, 0));
    const blendedNetPnl = round2(blendedGrossPnl - activeCharges);
    const stopLossNetPnl = round2(-actualRiskAmount - activeCharges);
    const effectiveLossAbs = Math.max(1, Math.abs(stopLossNetPnl));
    const blendedNetRR = round2(blendedNetPnl / effectiveLossAbs);

    // Expectancy metrics using winRatePct and blended payoff
    const pWin = Math.max(0, Math.min(1, winRatePct / 100));
    const pLoss = 1 - pWin;
    const breakevenWinRatePct =
      blendedNetRR > 0 ? round2((1 / (1 + blendedNetRR)) * 100) : 100;
    const expectedValuePerTrade = round2(pWin * blendedNetPnl + pLoss * stopLossNetPnl);
    const expectedRPerTrade =
      effectiveLossAbs > 0 ? round2(expectedValuePerTrade / effectiveLossAbs) : 0;
    const projected20Trades = round2(expectedValuePerTrade * 20);

    return {
      riskPerShare,
      targetRiskBudget: round2(targetRiskBudget),
      rawQtyByRisk,
      maxQtyByAllocation,
      positionSize,
      isCapitalCapped,
      capitalRequired,
      capitalUtilizationPct,
      actualRiskAmount,
      actualRiskPct,
      chargesAndSlippage,
      activeCharges,
      breakevenPrice,
      stopLossNetPnl,
      targetRows,
      blendedExitPrice,
      blendedGrossPnl,
      blendedNetPnl,
      blendedNetRR,
      breakevenWinRatePct,
      expectedValuePerTrade,
      expectedRPerTrade,
      projected20Trades,
      pnlAtPrice,
    };
  }, [
    baseCalc.riskPerShare,
    riskMode,
    virtualCapital,
    effectiveRiskPercent,
    fixedRiskAmount,
    maxAllocationPct,
    entryPrice,
    slippagePct,
    deductCharges,
    direction,
    scaleSplit,
    t1Price,
    t2Price,
    t3Price,
    winRatePct,
  ]);

  // Payoff chart domain (minPrice .. maxPrice)
  const chartDomain = useMemo(() => {
    const prices = [entryPrice, stopLossPrice, t1Price, t2Price, t3Price].filter(
      (p) => Number.isFinite(p) && p > 0
    );
    if (prices.length < 2) {
      const base = Math.max(10, entryPrice || 100);
      return { minPrice: base * 0.9, maxPrice: base * 1.15 };
    }
    const rawMin = Math.min(...prices);
    const rawMax = Math.max(...prices);
    const span = Math.max(entryPrice * 0.04, rawMax - rawMin);
    const pad = span * 0.14;
    return {
      minPrice: Math.max(0.05, round2(rawMin - pad)),
      maxPrice: round2(rawMax + pad),
    };
  }, [entryPrice, stopLossPrice, t1Price, t2Price, t3Price]);

  // Clamp simulated price when domain shifts
  useEffect(() => {
    setSimulatedPrice((prev) => {
      if (!Number.isFinite(prev) || prev < chartDomain.minPrice || prev > chartDomain.maxPrice) {
        return t1Price || entryPrice;
      }
      return prev;
    });
  }, [chartDomain.minPrice, chartDomain.maxPrice, t1Price, entryPrice]);

  const simMetrics = useMemo(
    () => sizing.pnlAtPrice(simulatedPrice),
    [sizing, simulatedPrice]
  );

  // Actions
  const handleDirectionSwitch = (nextDir: 'bullish' | 'bearish') => {
    if (nextDir === direction) return;
    const riskDist = Math.max(entryPrice * 0.02, Math.abs(entryPrice - stopLossPrice));
    const sign = nextDir === 'bullish' ? 1 : -1;
    const nextSl = round2(Math.max(0.05, entryPrice - sign * riskDist));
    const nextT1 = round2(Math.max(0.05, entryPrice + sign * riskDist * 2));
    const nextT2 = round2(Math.max(0.05, entryPrice + sign * riskDist * 3));
    const nextT3 = round2(Math.max(0.05, entryPrice + sign * riskDist * 4));
    setDirection(nextDir);
    setStopLossPrice(nextSl);
    setT1Price(nextT1);
    setT2Price(nextT2);
    setT3Price(nextT3);
    setSimulatedPrice(nextT1);
  };

  const applyRRPreset = (rr: number) => {
    const riskDist = Math.max(0.05, Math.abs(entryPrice - stopLossPrice));
    const sign = direction === 'bullish' ? 1 : -1;
    const nextT1 = round2(Math.max(0.05, entryPrice + sign * riskDist * rr));
    const nextT2 = round2(Math.max(0.05, entryPrice + sign * riskDist * (rr + 1)));
    const nextT3 = round2(Math.max(0.05, entryPrice + sign * riskDist * (rr + 2)));
    setT1Price(nextT1);
    setT2Price(nextT2);
    setT3Price(nextT3);
    setSimulatedPrice(nextT1);
  };

  const handleReset = () => {
    setDirection(initialValues.direction);
    setEntryPrice(initialValues.entryPrice);
    setStopLossPrice(initialValues.stopLossPrice);
    setT1Price(initialValues.t1Price);
    setT2Price(initialValues.t2Price);
    setT3Price(initialValues.t3Price);
    setVirtualCapital(initialValues.virtualCapital);
    setRiskMode('percent');
    setRiskPercent(initialValues.riskPercent);
    setFixedRiskAmount(
      Math.max(100, Math.round((initialValues.virtualCapital * initialValues.riskPercent) / 100))
    );
    setMaxAllocationPct(100);
    setSlippagePct(initialValues.slippagePct);
    setScaleSplit([50, 30, 20]);
    setSimulatedPrice(initialValues.t1Price || initialValues.entryPrice);
  };

  const handleApplyToPlanner = () => {
    if (!baseCalc.isValid) return;
    onApply({
      direction,
      entryPrice,
      stopLossPrice,
      t1Price,
      t2Price,
      t3Price,
      virtualCapital,
      riskPercent: effectiveRiskPercent,
      slippagePct,
    });
    onClose();
  };

  // SVG Payoff Geometry
  const SVG_W = 640;
  const SVG_H = 232;
  const PAD_L = 68;
  const PAD_R = 20;
  const PAD_T = 22;
  const PAD_B = 34;
  const PLOT_W = SVG_W - PAD_L - PAD_R;
  const PLOT_H = SVG_H - PAD_T - PAD_B;

  const payoffBounds = useMemo(() => {
    const pMin = sizing.pnlAtPrice(chartDomain.minPrice).net;
    const pMax = sizing.pnlAtPrice(chartDomain.maxPrice).net;
    const rawMinY = Math.min(0, pMin, pMax, sizing.stopLossNetPnl);
    const rawMaxY = Math.max(0, pMin, pMax, sizing.pnlAtPrice(t3Price).net);
    const padY = Math.max(250, (rawMaxY - rawMinY) * 0.14);
    return {
      minY: rawMinY - padY,
      maxY: rawMaxY + padY,
    };
  }, [sizing, chartDomain.minPrice, chartDomain.maxPrice, t3Price]);

  const xForPrice = (price: number) => {
    const span = Math.max(0.01, chartDomain.maxPrice - chartDomain.minPrice);
    const ratio = (price - chartDomain.minPrice) / span;
    return PAD_L + Math.max(0, Math.min(1, ratio)) * PLOT_W;
  };

  const yForPnl = (pnl: number) => {
    const span = Math.max(1, payoffBounds.maxY - payoffBounds.minY);
    const ratio = (pnl - payoffBounds.minY) / span;
    return PAD_T + PLOT_H - Math.max(0, Math.min(1, ratio)) * PLOT_H;
  };

  const updateSimulatedFromClientX = (clientX: number) => {
    const el = svgRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * SVG_W;
    const t = Math.max(0, Math.min(1, (relX - PAD_L) / PLOT_W));
    const nextPrice = round2(chartDomain.minPrice + t * (chartDomain.maxPrice - chartDomain.minPrice));
    setSimulatedPrice(nextPrice);
  };

  if (!isOpen) return null;

  const yZero = yForPnl(0);
  const xMin = xForPrice(chartDomain.minPrice);
  const xMax = xForPrice(chartDomain.maxPrice);
  const xBreakeven = xForPrice(sizing.breakevenPrice);
  const yAtMin = yForPnl(sizing.pnlAtPrice(chartDomain.minPrice).net);
  const yAtMax = yForPnl(sizing.pnlAtPrice(chartDomain.maxPrice).net);

  // Profit polygon and Loss polygon split cleanly at Breakeven
  const profitPoly =
    direction === 'bullish'
      ? `${xBreakeven},${yZero} ${xMax},${yAtMax} ${xMax},${yZero}`
      : `${xMin},${yAtMin} ${xBreakeven},${yZero} ${xMin},${yZero}`;
  const lossPoly =
    direction === 'bullish'
      ? `${xMin},${yZero} ${xMin},${yAtMin} ${xBreakeven},${yZero}`
      : `${xBreakeven},${yZero} ${xMax},${yAtMax} ${xMax},${yZero}`;

  const keyPoints = [
    { id: 'SL', price: stopLossPrice, color: 'var(--danger)', label: 'SL' },
    { id: 'Entry', price: entryPrice, color: 'var(--primary)', label: 'Entry' },
    { id: 'T1', price: t1Price, color: 'var(--success)', label: 'T1' },
    { id: 'T2', price: t2Price, color: 'var(--success)', label: 'T2' },
    { id: 'T3', price: t3Price, color: 'var(--success)', label: 'T3' },
  ];

  const simX = xForPrice(simulatedPrice);
  const simY = yForPnl(simMetrics.net);
  const atrMultiple =
    atr14 && atr14 > 0 ? round2(sizing.riskPerShare / atr14) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payoff-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-6xl max-h-[92vh] flex flex-col rounded-xl border border-line bg-surface text-ink shadow-2xl overflow-hidden">
        {/* Header */}
        <header className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-primary shrink-0" />
              <h2 id="payoff-modal-title" className="text-base font-semibold text-ink truncate">
                Position Sizing &amp; Risk-Reward Payoff Calculator
              </h2>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
              <span className="font-semibold text-ink">{symbol}</span>
              {companyName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate max-w-[260px]">{companyName}</span>
                </>
              )}
              {typeof ltp === 'number' && ltp > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">LTP {formatINR(ltp)}</span>
                </>
              )}
              {atr14 && atr14 > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">ATR(14) {formatINR(atr14)}</span>
                </>
              )}
              {sourceLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{sourceLabel}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleReset}
              className="h-9 px-3 rounded-lg border border-line bg-surface-secondary text-xs font-medium text-ink hover:text-primary flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close payoff calculator"
              className="h-9 w-9 rounded-lg border border-line bg-surface-secondary text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-line">
          {/* LEFT COLUMN: Controls & Position Sizing Inputs */}
          <div className="lg:col-span-5 p-5 space-y-5">
            {/* Direction & Risk Sizing Mode */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink">Trade Direction</span>
                <div className="inline-flex rounded-lg bg-surface-secondary border border-line p-0.5">
                  <button
                    type="button"
                    onClick={() => handleDirectionSwitch('bullish')}
                    className={`h-8 px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      direction === 'bullish'
                        ? 'bg-success-soft text-success'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <TrendingUp className="h-3.5 w-3.5" /> Long
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDirectionSwitch('bearish')}
                    className={`h-8 px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      direction === 'bearish'
                        ? 'bg-danger-soft text-danger-ink'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <TrendingDown className="h-3.5 w-3.5" /> Short
                  </button>
                </div>
              </div>

              {/* Capital + Presets */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="calc-capital" className="font-medium text-ink-muted">
                    Account Capital (₹)
                  </label>
                  <span className="font-mono tabular-nums text-ink font-semibold">
                    {formatINR(virtualCapital, 0)}
                  </span>
                </div>
                <input
                  id="calc-capital"
                  type="number"
                  min={1000}
                  step={10000}
                  value={Number.isFinite(virtualCapital) ? virtualCapital : 0}
                  onChange={(e) => setVirtualCapital(Math.max(0, Number(e.target.value)))}
                  className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-3 text-xs font-mono tabular-nums text-ink"
                />
                <div className="flex flex-wrap gap-1.5">
                  {CAPITAL_PRESETS.map((cap) => (
                    <button
                      key={cap}
                      type="button"
                      onClick={() => setVirtualCapital(cap)}
                      className={`h-7 px-2.5 rounded-md border text-[11px] font-mono tabular-nums transition-colors cursor-pointer ${
                        virtualCapital === cap
                          ? 'border-primary bg-primary-soft text-primary font-semibold'
                          : 'border-line bg-surface-secondary text-ink-muted hover:text-ink'
                      }`}
                    >
                      ₹{cap >= 100000 ? `${cap / 100000}L` : `${cap / 1000}K`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Risk Budget Mode */}
              <div className="space-y-2 pt-2 border-t border-line">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink-muted">Risk Per Trade</span>
                  <div className="inline-flex rounded-lg bg-surface-secondary border border-line p-0.5">
                    <button
                      type="button"
                      onClick={() => setRiskMode('percent')}
                      className={`h-7 px-2.5 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                        riskMode === 'percent'
                          ? 'bg-surface text-ink shadow-xs'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      % of Capital
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFixedRiskAmount(Math.max(100, Math.round((virtualCapital * effectiveRiskPercent) / 100)));
                        setRiskMode('fixed');
                      }}
                      className={`h-7 px-2.5 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                        riskMode === 'fixed'
                          ? 'bg-surface text-ink shadow-xs'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      Fixed ₹
                    </button>
                  </div>
                </div>

                {riskMode === 'percent' ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        aria-label="Risk percent slider"
                        min={0.25}
                        max={5}
                        step={0.25}
                        value={Math.min(5, Math.max(0.25, riskPercent))}
                        onChange={(e) => setRiskPercent(Number(e.target.value))}
                        className="flex-1 accent-[var(--primary)] cursor-pointer"
                      />
                      <div className="w-24">
                        <input
                          type="number"
                          aria-label="Risk percent value"
                          min={0.1}
                          max={25}
                          step={0.25}
                          value={riskPercent}
                          onChange={(e) => setRiskPercent(Number(e.target.value))}
                          className="w-full h-8 rounded-lg bg-surface-secondary border border-line px-2.5 text-xs font-mono tabular-nums text-right text-ink"
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        {RISK_PCT_PRESETS.map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => setRiskPercent(pct)}
                            className={`h-7 px-2 rounded-md border text-[11px] font-mono tabular-nums cursor-pointer ${
                              Math.abs(riskPercent - pct) < 0.001
                                ? 'border-primary bg-primary-soft text-primary font-semibold'
                                : 'border-line bg-surface-secondary text-ink-muted hover:text-ink'
                            }`}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-danger-ink font-medium">
                        Budget {formatINR(sizing.targetRiskBudget, 0)}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <input
                      type="number"
                      aria-label="Fixed rupee risk"
                      min={100}
                      step={500}
                      value={fixedRiskAmount}
                      onChange={(e) => setFixedRiskAmount(Math.max(0, Number(e.target.value)))}
                      className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-3 text-xs font-mono tabular-nums text-ink"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        {FIXED_RISK_PRESETS.map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => setFixedRiskAmount(amt)}
                            className={`h-7 px-2 rounded-md border text-[11px] font-mono tabular-nums cursor-pointer ${
                              fixedRiskAmount === amt
                                ? 'border-primary bg-primary-soft text-primary font-semibold'
                                : 'border-line bg-surface-secondary text-ink-muted hover:text-ink'
                            }`}
                          >
                            ₹{amt.toLocaleString('en-IN')}
                          </button>
                        ))}
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-ink-muted">
                        {effectiveRiskPercent.toFixed(2)}% of capital
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Max Capital Allocation Cap */}
              <div className="space-y-1.5 pt-2 border-t border-line">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-ink-muted">Max Position Allocation Cap</span>
                  <span className="font-mono tabular-nums text-ink">
                    {maxAllocationPct}% ({formatINR((virtualCapital * maxAllocationPct) / 100, 0)})
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Max position allocation cap percent"
                  min={10}
                  max={100}
                  step={5}
                  value={maxAllocationPct}
                  onChange={(e) => setMaxAllocationPct(Number(e.target.value))}
                  className="w-full accent-[var(--primary)] cursor-pointer"
                />
                {sizing.isCapitalCapped && (
                  <p className="text-[11px] text-warning-ink flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    Quantity capped at {sizing.maxQtyByAllocation} shares by {maxAllocationPct}% capital limit (risk-based size was {sizing.rawQtyByRisk}).
                  </p>
                )}
              </div>
            </div>

            {/* Price Levels + Quick R:R Presets */}
            <div className="pt-4 border-t border-line space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink">Entry, Stop-Loss &amp; Targets</span>
                <div className="flex items-center gap-1">
                  <span className="text-[11px] text-ink-muted mr-1">Set T1 R:R</span>
                  {RR_PRESETS.map((rr) => (
                    <button
                      key={rr}
                      type="button"
                      onClick={() => applyRRPreset(rr)}
                      className="h-6 px-2 rounded border border-line bg-surface-secondary text-[11px] font-mono tabular-nums text-ink hover:border-primary hover:text-primary cursor-pointer"
                    >
                      1:{rr}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <ModalNumberInput
                  label="Entry Price (₹)"
                  value={entryPrice}
                  onChange={setEntryPrice}
                  hint={
                    ltp && ltp > 0
                      ? `${entryPrice >= ltp ? '+' : ''}${(((entryPrice - ltp) / ltp) * 100).toFixed(2)}% vs LTP`
                      : undefined
                  }
                />
                <ModalNumberInput
                  label="Stop-Loss (₹)"
                  value={stopLossPrice}
                  onChange={setStopLossPrice}
                  tone="danger"
                  hint={`${baseCalc.stopLossPct.toFixed(2)}% risk${atrMultiple ? ` · ${atrMultiple}× ATR` : ''}`}
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <ModalNumberInput
                  label="Target 1 (₹)"
                  value={t1Price}
                  onChange={setT1Price}
                  tone="success"
                  hint={`1:${sizing.targetRows[0]?.rrGross.toFixed(2) ?? '0'}`}
                />
                <ModalNumberInput
                  label="Target 2 (₹)"
                  value={t2Price}
                  onChange={setT2Price}
                  tone="success"
                  hint={`1:${sizing.targetRows[1]?.rrGross.toFixed(2) ?? '0'}`}
                />
                <ModalNumberInput
                  label="Target 3 (₹)"
                  value={t3Price}
                  onChange={setT3Price}
                  tone="success"
                  hint={`1:${sizing.targetRows[2]?.rrGross.toFixed(2) ?? '0'}`}
                />
              </div>

              {/* Scale-out allocation & charges */}
              <div className="pt-3 border-t border-line space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink-muted">Target Scale-Out Split (%)</span>
                  <div className="flex flex-wrap gap-1">
                    {SCALE_PRESETS.map((preset) => {
                      const active =
                        scaleSplit[0] === preset.split[0] &&
                        scaleSplit[1] === preset.split[1] &&
                        scaleSplit[2] === preset.split[2];
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setScaleSplit(preset.split)}
                          className={`h-6 px-2 rounded border text-[11px] font-mono tabular-nums cursor-pointer ${
                            active
                              ? 'border-primary bg-primary-soft text-primary font-semibold'
                              : 'border-line bg-surface-secondary text-ink-muted hover:text-ink'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                  <ModalNumberInput
                    label="Slippage Assumption (%)"
                    value={slippagePct}
                    onChange={(n) => setSlippagePct(Math.max(0, Math.min(5, n)))}
                    step={0.05}
                  />
                  <div className="flex flex-col justify-end">
                    <label className="flex items-center justify-between h-9 px-3 rounded-lg border border-line bg-surface-secondary cursor-pointer">
                      <span className="text-xs text-ink font-medium">Deduct NSE Charges</span>
                      <input
                        type="checkbox"
                        checked={deductCharges}
                        onChange={(e) => setDeductCharges(e.target.checked)}
                        className="h-4 w-4 accent-[var(--primary)] cursor-pointer"
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Visual Payoff Diagram, Live Scrub Readout, Target Table & Expectancy */}
          <div className="lg:col-span-7 p-5 space-y-5 bg-bg/40">
            {!baseCalc.isValid && (
              <div className="rounded-lg bg-danger-soft/80 border border-line px-3.5 py-2.5 text-xs text-danger-ink space-y-1">
                {baseCalc.validationErrors.map((err) => (
                  <div key={err}>• {err}</div>
                ))}
              </div>
            )}

            {/* Top 4 KPI Strip (Single elevation, clean hairline dividers) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <MetricReadout
                label="Position Size"
                value={`${sizing.positionSize} sh`}
                sub={`${formatINR(sizing.capitalRequired, 0)} (${sizing.capitalUtilizationPct}%)`}
                tone="primary"
              />
              <MetricReadout
                label="Max Loss at SL"
                value={formatINR(sizing.stopLossNetPnl, 0)}
                sub={`${sizing.actualRiskPct.toFixed(2)}% of capital`}
                tone="danger"
              />
              <MetricReadout
                label="Blended Net Profit"
                value={`+${formatINR(Math.max(0, sizing.blendedNetPnl), 0)}`}
                sub={`Net R:R 1 : ${sizing.blendedNetRR.toFixed(2)}`}
                tone="success"
              />
              <MetricReadout
                label="Breakeven Price"
                value={formatINR(sizing.breakevenPrice)}
                sub={`Charges ${formatINR(sizing.activeCharges, 0)}`}
              />
            </div>

            {/* Interactive SVG Risk-Reward Payoff Curve */}
            <div className="rounded-xl border border-line bg-surface p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-ink">
                    Interactive Payoff Curve ({deductCharges ? 'Net of Charges & Slippage' : 'Gross P&L'})
                  </h3>
                  <p className="text-[11px] text-ink-muted">
                    Move cursor across chart or drag the price slider below to inspect P&amp;L at any exit price
                  </p>
                </div>
                <div className="text-xs font-mono tabular-nums flex items-center gap-2">
                  <span className="text-ink-muted">Exit {formatINR(simulatedPrice)}</span>
                  <span aria-hidden="true" className="text-line">|</span>
                  <span
                    className={`font-bold ${
                      simMetrics.net >= 0 ? 'text-success' : 'text-danger-ink'
                    }`}
                  >
                    {simMetrics.net >= 0 ? '+' : ''}
                    {formatINR(simMetrics.net, 0)} ({simMetrics.rMultiple >= 0 ? '+' : ''}
                    {simMetrics.rMultiple.toFixed(2)}R)
                  </span>
                </div>
              </div>

              <div className="w-full overflow-hidden">
                <svg
                  ref={svgRef}
                  viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                  className="w-full h-auto select-none touch-none cursor-crosshair"
                  onPointerDown={(e) => {
                    setIsScrubbing(true);
                    updateSimulatedFromClientX(e.clientX);
                  }}
                  onPointerMove={(e) => {
                    if (isScrubbing || e.pointerType === 'mouse') {
                      updateSimulatedFromClientX(e.clientX);
                    }
                  }}
                  onPointerUp={() => setIsScrubbing(false)}
                  onPointerLeave={() => setIsScrubbing(false)}
                >
                  {/* Subtle horizontal gridlines */}
                  {[0.15, 0.5, 0.85].map((frac) => {
                    const y = PAD_T + frac * PLOT_H;
                    const val =
                      payoffBounds.maxY - frac * (payoffBounds.maxY - payoffBounds.minY);
                    return (
                      <g key={frac}>
                        <line
                          x1={PAD_L}
                          x2={SVG_W - PAD_R}
                          y1={y}
                          y2={y}
                          stroke="var(--border)"
                          strokeDasharray="3 4"
                          strokeWidth="1"
                        />
                        <text
                          x={PAD_L - 8}
                          y={y + 3}
                          textAnchor="end"
                          fontSize="10"
                          fontFamily="var(--font-mono)"
                          fill="var(--text-secondary)"
                        >
                          {val >= 0 ? '+' : '-'}₹{Math.abs(Math.round(val)).toLocaleString('en-IN')}
                        </text>
                      </g>
                    );
                  })}

                  {/* Profit & Loss Shaded Zones */}
                  <polygon points={lossPoly} fill="var(--danger)" fillOpacity="0.14" />
                  <polygon points={profitPoly} fill="var(--success)" fillOpacity="0.16" />

                  {/* Zero P&L Baseline */}
                  <line
                    x1={PAD_L}
                    x2={SVG_W - PAD_R}
                    y1={yZero}
                    y2={yZero}
                    stroke="var(--text-secondary)"
                    strokeWidth="1.25"
                    strokeDasharray="4 3"
                  />
                  <text
                    x={PAD_L - 8}
                    y={yZero + 3}
                    textAnchor="end"
                    fontSize="10"
                    fontWeight="600"
                    fontFamily="var(--font-mono)"
                    fill="var(--text-primary)"
                  >
                    ₹0
                  </text>

                  {/* Main Payoff Line */}
                  <line
                    x1={xMin}
                    y1={yAtMin}
                    x2={xMax}
                    y2={yAtMax}
                    stroke="var(--primary)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />

                  {/* Vertical Guides & Markers for SL, Entry, T1, T2, T3 */}
                  {keyPoints.map((pt) => {
                    if (!Number.isFinite(pt.price) || pt.price <= 0) return null;
                    const px = xForPrice(pt.price);
                    const py = yForPnl(sizing.pnlAtPrice(pt.price).net);
                    return (
                      <g key={pt.id}>
                        <line
                          x1={px}
                          x2={px}
                          y1={PAD_T}
                          y2={PAD_T + PLOT_H}
                          stroke={pt.color}
                          strokeOpacity="0.35"
                          strokeDasharray="2 3"
                          strokeWidth="1"
                        />
                        <circle
                          cx={px}
                          cy={py}
                          r="4"
                          fill={pt.color}
                          stroke="var(--surface)"
                          strokeWidth="1.5"
                        />
                        <text
                          x={px}
                          y={SVG_H - 12}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight="600"
                          fontFamily="var(--font-mono)"
                          fill={pt.color}
                        >
                          {pt.label}
                        </text>
                      </g>
                    );
                  })}

                  {/* Interactive Scrub Cursor */}
                  <line
                    x1={simX}
                    x2={simX}
                    y1={PAD_T}
                    y2={PAD_T + PLOT_H}
                    stroke="var(--text-primary)"
                    strokeWidth="1"
                    strokeOpacity="0.65"
                  />
                  <circle
                    cx={simX}
                    cy={simY}
                    r="6"
                    fill={simMetrics.net >= 0 ? 'var(--success)' : 'var(--danger)'}
                    stroke="var(--surface)"
                    strokeWidth="2"
                  />
                </svg>
              </div>

              {/* Interactive What-If Price Slider */}
              <div className="pt-2 border-t border-line space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-medium text-ink-muted flex items-center gap-1.5">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
                    Simulate Exit Price
                  </span>
                  <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                    <span className="text-ink">
                      Price <strong>{formatINR(simulatedPrice)}</strong> (
                      {simMetrics.movePct >= 0 ? '+' : ''}
                      {simMetrics.movePct.toFixed(2)}%)
                    </span>
                    <span className="text-ink-muted">
                      Capital Impact:{' '}
                      <strong className={simMetrics.net >= 0 ? 'text-success' : 'text-danger-ink'}>
                        {simMetrics.capitalImpactPct >= 0 ? '+' : ''}
                        {simMetrics.capitalImpactPct.toFixed(2)}%
                      </strong>
                    </span>
                  </div>
                </div>
                <input
                  type="range"
                  aria-label="Simulate exit price"
                  min={chartDomain.minPrice}
                  max={chartDomain.maxPrice}
                  step={Math.max(0.05, round2((chartDomain.maxPrice - chartDomain.minPrice) / 200))}
                  value={simulatedPrice}
                  onChange={(e) => setSimulatedPrice(Number(e.target.value))}
                  className="w-full accent-[var(--primary)] cursor-pointer"
                />
              </div>
            </div>

            {/* Target Ladder & Scale-Out Payoff Table */}
            <div className="rounded-xl border border-line bg-surface overflow-hidden">
              <div className="px-4 py-2.5 border-b border-line flex items-center justify-between text-xs">
                <span className="font-semibold text-ink">Payoff Ladder &amp; Scale-Out Breakdown</span>
                <span className="font-mono tabular-nums text-ink-muted">
                  Blended Exit {formatINR(sizing.blendedExitPrice)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-line text-[11px] text-ink-muted bg-surface-secondary/40">
                      <th className="py-2 px-3.5 text-left font-medium">Level</th>
                      <th className="py-2 px-3 text-right font-medium">Price</th>
                      <th className="py-2 px-3 text-right font-medium">Move</th>
                      <th className="py-2 px-3 text-right font-medium">R:R</th>
                      <th className="py-2 px-3 text-right font-medium">Scale Qty</th>
                      <th className="py-2 px-3.5 text-right font-medium">Full Net P&amp;L</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line font-mono tabular-nums">
                    <tr
                      onClick={() => setSimulatedPrice(stopLossPrice)}
                      className="hover:bg-surface-secondary/50 cursor-pointer"
                    >
                      <td className="py-2 px-3.5 font-sans font-medium text-danger-ink">Stop-Loss</td>
                      <td className="py-2 px-3 text-right text-ink">{formatINR(stopLossPrice)}</td>
                      <td className="py-2 px-3 text-right text-danger-ink">
                        {sizing.pnlAtPrice(stopLossPrice).movePct.toFixed(2)}%
                      </td>
                      <td className="py-2 px-3 text-right text-danger-ink">-1.00R</td>
                      <td className="py-2 px-3 text-right text-ink-muted">{sizing.positionSize} (100%)</td>
                      <td className="py-2 px-3.5 text-right font-semibold text-danger-ink">
                        {formatINR(sizing.stopLossNetPnl, 0)}
                      </td>
                    </tr>
                    {sizing.targetRows.map((row) => (
                      <tr
                        key={row.label}
                        onClick={() => setSimulatedPrice(row.price)}
                        className="hover:bg-surface-secondary/50 cursor-pointer"
                      >
                        <td className="py-2 px-3.5 font-sans font-medium text-ink">{row.label}</td>
                        <td className="py-2 px-3 text-right text-success font-semibold">
                          {formatINR(row.price)}
                        </td>
                        <td className="py-2 px-3 text-right text-success">
                          {row.movePct >= 0 ? '+' : ''}
                          {row.movePct.toFixed(2)}%
                        </td>
                        <td className="py-2 px-3 text-right text-ink">1:{row.rrGross.toFixed(2)}</td>
                        <td className="py-2 px-3 text-right text-ink-muted">
                          {row.shares} ({row.weightPct.toFixed(0)}%)
                        </td>
                        <td className="py-2 px-3.5 text-right font-semibold text-success">
                          +{formatINR(row.fullNet, 0)}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-surface-secondary/40 font-semibold">
                      <td className="py-2.5 px-3.5 font-sans text-ink">Blended Scale-Out</td>
                      <td className="py-2.5 px-3 text-right text-ink">
                        {formatINR(sizing.blendedExitPrice)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-ink-muted">—</td>
                      <td className="py-2.5 px-3 text-right text-primary">
                        1:{sizing.blendedNetRR.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-ink">{sizing.positionSize} sh</td>
                      <td
                        className={`py-2.5 px-3.5 text-right ${
                          sizing.blendedNetPnl >= 0 ? 'text-success' : 'text-danger-ink'
                        }`}
                      >
                        {sizing.blendedNetPnl >= 0 ? '+' : ''}
                        {formatINR(sizing.blendedNetPnl, 0)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Expectancy & Breakeven Win-Rate Simulator */}
            <div className="rounded-xl border border-line bg-surface p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-ink">Expectancy &amp; Win-Rate Sensitivity</span>
                <span
                  className={`font-semibold ${
                    sizing.expectedValuePerTrade > 0
                      ? 'text-success'
                      : sizing.expectedValuePerTrade < 0
                        ? 'text-danger-ink'
                        : 'text-ink-muted'
                  }`}
                >
                  {sizing.expectedValuePerTrade > 0
                    ? 'Positive Mathematical Edge'
                    : sizing.expectedValuePerTrade < 0
                      ? 'Negative Mathematical Edge'
                      : 'Breakeven Expectancy'}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs text-ink-muted whitespace-nowrap">Assumed Win Rate</span>
                <input
                  type="range"
                  aria-label="Assumed win rate percent"
                  min={20}
                  max={80}
                  step={1}
                  value={winRatePct}
                  onChange={(e) => setWinRatePct(Number(e.target.value))}
                  className="flex-1 accent-[var(--primary)] cursor-pointer"
                />
                <span className="w-12 text-right font-mono tabular-nums text-xs font-semibold text-ink">
                  {winRatePct}%
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-1 text-xs font-mono tabular-nums">
                <div>
                  <div className="font-sans text-[11px] text-ink-muted">Breakeven Win Rate</div>
                  <div className="mt-0.5 font-semibold text-ink">
                    {sizing.breakevenWinRatePct.toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className="font-sans text-[11px] text-ink-muted">Expected Value / Trade</div>
                  <div
                    className={`mt-0.5 font-semibold ${
                      sizing.expectedValuePerTrade >= 0 ? 'text-success' : 'text-danger-ink'
                    }`}
                  >
                    {sizing.expectedValuePerTrade >= 0 ? '+' : ''}
                    {formatINR(sizing.expectedValuePerTrade, 0)} ({sizing.expectedRPerTrade >= 0 ? '+' : ''}
                    {sizing.expectedRPerTrade.toFixed(2)}R)
                  </div>
                </div>
                <div>
                  <div className="font-sans text-[11px] text-ink-muted">Projected 20-Trade Net</div>
                  <div
                    className={`mt-0.5 font-semibold ${
                      sizing.projected20Trades >= 0 ? 'text-success' : 'text-danger-ink'
                    }`}
                  >
                    {sizing.projected20Trades >= 0 ? '+' : ''}
                    {formatINR(sizing.projected20Trades, 0)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <footer className="px-5 py-3.5 border-t border-line bg-surface flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-ink-muted font-mono tabular-nums">
            {sizing.positionSize} shares · Entry {formatINR(entryPrice)} · SL {formatINR(stopLossPrice)} ·
            T1 {formatINR(t1Price)}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-lg border border-line bg-surface-secondary text-xs font-medium text-ink hover:text-primary cursor-pointer whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApplyToPlanner}
              disabled={!baseCalc.isValid}
              className="h-9 px-4 rounded-lg bg-primary text-white text-xs font-semibold flex items-center gap-1.5 hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Check className="h-3.5 w-3.5" /> Apply to Trade Planner <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

function ModalNumberInput({
  label,
  value,
  onChange,
  step = 0.5,
  tone,
  hint,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  step?: number;
  tone?: 'success' | 'danger';
  hint?: string;
}) {
  return (
    <div>
      <label className="block text-[11px] font-medium text-ink-muted mb-1">{label}</label>
      <input
        type="number"
        step={step}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => onChange(Number(e.target.value))}
        className={`w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 font-mono tabular-nums ${
          tone === 'success'
            ? 'text-success font-semibold'
            : tone === 'danger'
              ? 'text-danger-ink font-semibold'
              : 'text-ink'
        }`}
      />
      {hint && <div className="mt-1 text-[10px] font-mono tabular-nums text-ink-muted">{hint}</div>}
    </div>
  );
}

function MetricReadout({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub: string;
  tone?: 'primary' | 'success' | 'danger';
}) {
  return (
    <div className="rounded-lg border border-line bg-surface p-3">
      <div className="text-[11px] text-ink-muted">{label}</div>
      <div
        className={`mt-1 text-sm font-bold font-mono tabular-nums ${
          tone === 'primary'
            ? 'text-primary'
            : tone === 'success'
              ? 'text-success'
              : tone === 'danger'
                ? 'text-danger-ink'
                : 'text-ink'
        }`}
      >
        {value}
      </div>
      <div className="mt-0.5 text-[11px] font-mono tabular-nums text-ink-muted truncate">{sub}</div>
    </div>
  );
}
