import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AreaSeries,
  ColorType,
  createChart,
  CrosshairMode,
  HistogramSeries,
  IChartApi,
  Logical,
  TickMarkType,
  Time,
  UTCTimestamp,
} from 'lightweight-charts';
import {
  AlertTriangle,
  Download,
  GitCompare,
  Play,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { loadPageState, savePageState } from '../engine/pageState';
import { formatINR, formatIST } from '../engine/risk';
import { getPreferredDateRangePreset } from '../engine/userChartConfig';
import { TradeForgeStore } from '../store/useTradeForgeStore';
import {
  BacktestConfig,
  BacktestResult,
  CHART_DATE_RANGE_MAP,
  CHART_DATE_RANGE_PRESETS,
  ChartDateRangePreset,
  UniverseId,
} from '../types/tradeforge';

interface BacktestingViewProps {
  store: TradeForgeStore;
  onInspectChart: (symbol: string) => void;
}

export function BacktestingView({ store, onInspectChart }: BacktestingViewProps) {
  const {
    strategies,
    instruments,
    backtestHistory,
    executeBacktest,
    deleteBacktestResult,
    resolvedTheme,
    darkPalette,
  } = store;

  const btDefaults = store.workspaceDefaults.backtest;
  const defaultSym = store.workspaceDefaults.general.defaultSymbol;

  const savedBacktest = useMemo(() => {
    const defaultCfg: BacktestConfig = {
      strategyId: strategies[0]?.id ?? '',
      mode: btDefaults.mode,
      symbol: instruments.some((i) => i.symbol === defaultSym)
        ? defaultSym
        : instruments[0]?.symbol ?? 'RELIANCE',
      universe: btDefaults.universe,
      initialCapital: store.riskDefaults.virtualCapital,
      riskPercent: store.riskDefaults.riskPercent,
      maxOpenPositions: btDefaults.maxOpenPositions,
      maxHoldingBars: btDefaults.maxHoldingBars,
      slippagePct: store.riskDefaults.slippagePct,
      brokeragePerOrder: btDefaults.brokeragePerOrder,
      conservativeSameBarSlFirst: btDefaults.conservativeSameBarSlFirst,
      walkForwardTrainRatio: btDefaults.walkForwardTrainRatio,
    };
    const loaded = loadPageState<{
      config: Partial<BacktestConfig>;
      tradeFilter: 'All' | 'Winners' | 'Losers' | 'In-Sample' | 'Out-of-Sample';
    }>('backtesting', {
      config: defaultCfg,
      tradeFilter: 'All',
    });
    const mergedCfg: BacktestConfig = { ...defaultCfg, ...(loaded.config ?? {}) };
    if (!strategies.some((s) => s.id === mergedCfg.strategyId)) {
      mergedCfg.strategyId = strategies[0]?.id ?? '';
    }
    if (!instruments.some((i) => i.symbol === mergedCfg.symbol)) {
      mergedCfg.symbol = defaultCfg.symbol;
    }
    return { config: mergedCfg, tradeFilter: loaded.tradeFilter };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [config, setConfig] = useState<BacktestConfig>(() => savedBacktest.config);

  const [selectedRunId, setSelectedRunId] = useState<string | null>(
    backtestHistory[0]?.id ?? null
  );
  const [tradeFilter, setTradeFilter] = useState<
    'All' | 'Winners' | 'Losers' | 'In-Sample' | 'Out-of-Sample'
  >(() => savedBacktest.tradeFilter);

  useEffect(() => {
    savePageState('backtesting', { config, tradeFilter });
  }, [config, tradeFilter]);

  const activeResult: BacktestResult | null = useMemo(() => {
    if (backtestHistory.length === 0) return null;
    return backtestHistory.find((r) => r.id === selectedRunId) ?? backtestHistory[0];
  }, [backtestHistory, selectedRunId]);

  const handleRun = () => {
    const res = executeBacktest(config);
    if (res) setSelectedRunId(res.id);
  };

  const filteredTrades = useMemo(() => {
    if (!activeResult) return [];
    return activeResult.trades.filter((t) => {
      if (tradeFilter === 'Winners') return t.netPnl > 0;
      if (tradeFilter === 'Losers') return t.netPnl <= 0;
      if (tradeFilter === 'In-Sample') return t.segment === 'In-Sample';
      if (tradeFilter === 'Out-of-Sample') return t.segment === 'Out-of-Sample';
      return true;
    });
  }, [activeResult, tradeFilter]);

  const handleExportTradesCsv = () => {
    if (!activeResult) return;
    const header =
      'Symbol,Segment,EntryDate,ExitDate,EntryPrice,ExitPrice,StopLoss,Target,Qty,HoldingBars,NetPnL_INR,ReturnPct,R_Multiple,ExitReason\n';
    const rows = activeResult.trades
      .map((t) =>
        [
          t.symbol,
          t.segment,
          new Date(t.entryTime * 1000).toISOString().slice(0, 10),
          new Date(t.exitTime * 1000).toISOString().slice(0, 10),
          t.entryPrice,
          t.exitPrice,
          t.stopLossPrice,
          t.targetPrice,
          t.quantity,
          t.holdingBars,
          t.netPnl,
          t.returnPct,
          t.rMultiple,
          `"${t.exitReason}"`,
        ].join(',')
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tradeforge-backtest-${activeResult.strategyName.toLowerCase().replace(/\s+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Methodology Banner */}
      <div className="rounded-xl border border-line bg-surface p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-start gap-2.5 text-ink-muted">
          <ShieldCheck className="h-4 w-4 text-success shrink-0 mt-0.5" />
          <span>
            <strong className="text-ink">Zero Look-Ahead Event-Driven Replay</strong> — Signals are
            evaluated strictly on completed daily close <code className="font-mono">bar[t]</code>,
            entries execute on <code className="font-mono">bar[t+1]</code> open with slippage &amp;
            NSE delivery charges, and same-bar SL/Target conflicts default conservatively to Stop-Loss
            first.
          </span>
        </div>
      </div>

      {/* Backtest Configuration Workbench */}
      <section className="rounded-xl border border-line bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-ink flex items-center gap-1.5">
              <GitCompare className="h-4 w-4 text-primary" />
              <span>Strategy Historical Backtest Parameters</span>
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Replay any saved strategy across a single NSE stock or an entire index universe with In-Sample / Out-of-Sample walk-forward split.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRun}
            className="h-9 px-4 rounded-lg bg-primary text-white text-xs font-semibold flex items-center gap-1.5 hover:opacity-95 cursor-pointer whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5 fill-current" /> Run Historical Backtest
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-medium text-ink-muted mb-1">Strategy</label>
            <select
              value={config.strategyId}
              onChange={(e) => setConfig((p) => ({ ...p, strategyId: e.target.value }))}
              className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 font-semibold text-ink"
            >
              {strategies.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (v{s.activeVersion} · {s.category})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-ink-muted mb-1">Replay Scope</label>
            <select
              value={config.mode}
              onChange={(e) =>
                setConfig((p) => ({ ...p, mode: e.target.value as BacktestConfig['mode'] }))
              }
              className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 text-ink"
            >
              <option value="universe">Multi-Stock Universe</option>
              <option value="single_stock">Single Stock Replay</option>
            </select>
          </div>

          {config.mode === 'universe' ? (
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">Universe</label>
              <select
                value={config.universe}
                onChange={(e) =>
                  setConfig((p) => ({ ...p, universe: e.target.value as UniverseId }))
                }
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 text-ink"
              >
                <option value="NIFTY_50">Nifty 50</option>
                <option value="NIFTY_100">Nifty 100</option>
                <option value="NIFTY_200">Nifty 200</option>
                <option value="NIFTY_500">Nifty 500 (Full Loaded Universe)</option>
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-[11px] font-medium text-ink-muted mb-1">NSE Symbol</label>
              <select
                value={config.symbol}
                onChange={(e) => setConfig((p) => ({ ...p, symbol: e.target.value }))}
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 font-semibold text-ink"
              >
                {instruments.map((i) => (
                  <option key={i.symbol} value={i.symbol}>
                    {i.symbol} — {i.sector}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-ink-muted mb-1">Initial Capital (₹)</label>
            <input
              type="number"
              step={50000}
              min={25000}
              value={config.initialCapital}
              onChange={(e) => setConfig((p) => ({ ...p, initialCapital: Number(e.target.value) }))}
              className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 font-mono tabular-nums text-ink"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-ink-muted mb-1">Risk Per Trade (%)</label>
            <input
              type="number"
              step={0.25}
              min={0.25}
              max={5}
              value={config.riskPercent}
              onChange={(e) => setConfig((p) => ({ ...p, riskPercent: Number(e.target.value) }))}
              className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 font-mono tabular-nums text-ink"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-ink-muted mb-1">Max Open Positions</label>
            <input
              type="number"
              min={1}
              max={15}
              value={config.maxOpenPositions}
              onChange={(e) => setConfig((p) => ({ ...p, maxOpenPositions: Number(e.target.value) }))}
              className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2.5 font-mono tabular-nums text-ink"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-ink-muted mb-1">
              Max Hold Bars · Slippage (%)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={5}
                max={120}
                value={config.maxHoldingBars}
                onChange={(e) => setConfig((p) => ({ ...p, maxHoldingBars: Number(e.target.value) }))}
                title="Maximum holding bars before time exit"
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2 font-mono tabular-nums text-ink"
              />
              <input
                type="number"
                step={0.05}
                min={0}
                max={2}
                value={config.slippagePct}
                onChange={(e) => setConfig((p) => ({ ...p, slippagePct: Number(e.target.value) }))}
                title="Estimated per-side slippage %"
                className="w-full h-9 rounded-lg bg-surface-secondary border border-line px-2 font-mono tabular-nums text-ink"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line text-xs">
          <label className="flex items-center gap-2 text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={config.conservativeSameBarSlFirst}
              onChange={(e) =>
                setConfig((p) => ({ ...p, conservativeSameBarSlFirst: e.target.checked }))
              }
            />
            <span>Conservative Same-Bar Execution (Stop-Loss prioritized before Target if both hit)</span>
          </label>

          <div className="flex items-center gap-2 text-ink-muted">
            <span>Walk-Forward Split:</span>
            <select
              value={config.walkForwardTrainRatio}
              onChange={(e) =>
                setConfig((p) => ({ ...p, walkForwardTrainRatio: Number(e.target.value) }))
              }
              className="h-8 rounded-md bg-surface-secondary border border-line px-2 font-mono text-ink"
            >
              <option value={0.65}>65% IS / 35% OOS</option>
              <option value={0.7}>70% IS / 30% OOS</option>
              <option value={0.8}>80% IS / 20% OOS</option>
            </select>
          </div>
        </div>
      </section>

      {/* Empty State vs Active Backtest Results */}
      {!activeResult ? (
        <section className="rounded-xl border border-line bg-surface p-10 text-center space-y-3">
          <GitCompare className="h-7 w-7 mx-auto text-primary" />
          <h3 className="text-sm font-semibold text-ink">Ready to Simulate Historical Performance</h3>
          <p className="text-xs text-ink-muted max-w-lg mx-auto leading-relaxed">
            Select any predefined or custom strategy above and click &ldquo;Run Historical Backtest&rdquo; to generate a daily equity curve, drawdown profile, walk-forward validation split, and full trade ledger.
          </p>
        </section>
      ) : (
        <>
          {/* Recent Backtest Runs Selector */}
          {backtestHistory.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-ink-muted font-medium">Saved Runs:</span>
              {backtestHistory.map((run) => (
                <div
                  key={run.id}
                  className={`inline-flex items-center rounded-lg border overflow-hidden ${
                    run.id === activeResult.id
                      ? 'border-primary bg-primary-soft text-primary'
                      : 'border-line bg-surface text-ink-muted'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedRunId(run.id)}
                    className="px-2.5 py-1.5 font-medium cursor-pointer whitespace-nowrap"
                  >
                    {run.strategyName} ({run.netReturnPct >= 0 ? '+' : ''}
                    {run.netReturnPct}%)
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteBacktestResult(run.id)}
                    aria-label="Remove run"
                    className="px-1.5 py-1.5 hover:text-danger-ink cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Performance KPI Grid */}
          <section className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3">
            <MetricTile
              label="Final Equity"
              value={formatINR(activeResult.finalEquity, 0)}
              sub={`Start ${formatINR(activeResult.config.initialCapital, 0)}`}
              tone={activeResult.netReturnPct >= 0 ? 'success' : 'danger'}
            />
            <MetricTile
              label="Net Return"
              value={`${activeResult.netReturnPct >= 0 ? '+' : ''}${activeResult.netReturnPct.toFixed(2)}%`}
              sub={`CAGR ${activeResult.cagrPct >= 0 ? '+' : ''}${activeResult.cagrPct.toFixed(1)}%`}
              tone={activeResult.netReturnPct >= 0 ? 'success' : 'danger'}
            />
            <MetricTile
              label="Max Drawdown"
              value={`-${activeResult.maxDrawdownPct.toFixed(2)}%`}
              sub="Peak-to-trough"
              tone="danger"
            />
            <MetricTile
              label="Win Rate"
              value={`${activeResult.winRatePct.toFixed(1)}%`}
              sub={`${activeResult.winningTrades}W / ${activeResult.losingTrades}L`}
            />
            <MetricTile
              label="Profit Factor"
              value={activeResult.profitFactor.toFixed(2)}
              sub={`${activeResult.totalTrades} trades`}
              tone={activeResult.profitFactor >= 1.3 ? 'success' : undefined}
            />
            <MetricTile
              label="Expectancy"
              value={formatINR(activeResult.expectancyINR, 0)}
              sub={`Avg ${activeResult.avgRMultiple >= 0 ? '+' : ''}${activeResult.avgRMultiple.toFixed(2)}R`}
              tone={activeResult.expectancyINR >= 0 ? 'primary' : 'danger'}
            />
            <MetricTile
              label="Sharpe Ratio"
              value={activeResult.sharpeRatio.toFixed(2)}
              sub="Annualized (6% Rf)"
            />
            <MetricTile
              label="Avg Hold"
              value={`${activeResult.avgHoldingBars.toFixed(1)} bars`}
              sub={`${activeResult.symbolsTested} stocks`}
            />
          </section>

          {/* Interactive Equity Curve + Drawdown Chart */}
          <EquityCurveChart
            result={activeResult}
            resolvedTheme={resolvedTheme}
            darkPalette={darkPalette}
          />

          {/* Walk-Forward Validation Table */}
          <section className="rounded-xl border border-line bg-surface p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  Walk-Forward Validation (In-Sample vs Out-of-Sample)
                </h3>
                <p className="text-xs text-ink-muted mt-0.5">
                  Compare historical training period against unseen forward window to detect parameter overfitting.
                </p>
              </div>
              {activeResult.walkForward.outOfSample.trades === 0 ? (
                <span className="text-xs text-warning-ink flex items-center gap-1">
                  <AlertTriangle className="h-3.5 w-3.5" /> No Out-of-Sample Trades Fired
                </span>
              ) : (
                <span className="text-xs font-mono text-ink-muted">
                  Computed in {activeResult.durationMs}ms · {formatIST(activeResult.ranAtUtc)}
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-line text-ink-muted text-left">
                    <th className="py-2 pr-4 font-medium">Window</th>
                    <th className="py-2 px-3 font-medium text-right">Trades</th>
                    <th className="py-2 px-3 font-medium text-right">Win Rate</th>
                    <th className="py-2 px-3 font-medium text-right">Profit Factor</th>
                    <th className="py-2 px-3 font-medium text-right">Avg R-Multiple</th>
                    <th className="py-2 pl-3 font-medium text-right">Net P&amp;L (INR)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line font-mono tabular-nums">
                  {[activeResult.walkForward.inSample, activeResult.walkForward.outOfSample].map(
                    (seg) => (
                      <tr key={seg.label}>
                        <td className="py-2.5 pr-4 font-sans font-semibold text-ink">{seg.label}</td>
                        <td className="py-2.5 px-3 text-right text-ink">{seg.trades}</td>
                        <td className="py-2.5 px-3 text-right text-ink">{seg.winRatePct.toFixed(1)}%</td>
                        <td className="py-2.5 px-3 text-right text-ink">{seg.profitFactor.toFixed(2)}</td>
                        <td
                          className={`py-2.5 px-3 text-right ${
                            seg.avgR >= 0 ? 'text-success' : 'text-danger-ink'
                          }`}
                        >
                          {seg.avgR >= 0 ? '+' : ''}
                          {seg.avgR.toFixed(2)}R
                        </td>
                        <td
                          className={`py-2.5 pl-3 text-right font-semibold ${
                            seg.netPnl >= 0 ? 'text-success' : 'text-danger-ink'
                          }`}
                        >
                          {seg.netPnl >= 0 ? '+' : ''}
                          {formatINR(seg.netPnl)}
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Simulated Trade Ledger */}
          <section className="rounded-xl border border-line bg-surface overflow-hidden">
            <div className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  Simulated Trade Ledger ({filteredTrades.length} of {activeResult.totalTrades})
                </h3>
                <p className="text-xs text-ink-muted mt-0.5">
                  Includes estimated slippage ({activeResult.config.slippagePct}%) and delivery STT/brokerage
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg bg-surface-secondary border border-line p-0.5 text-xs">
                  {(['All', 'Winners', 'Losers', 'In-Sample', 'Out-of-Sample'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setTradeFilter(f)}
                      className={`px-2.5 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap ${
                        tradeFilter === f
                          ? 'bg-surface text-primary font-semibold'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleExportTradesCsv}
                  className="h-8 px-3 rounded-lg border border-line bg-surface-secondary text-xs font-medium text-ink hover:text-primary flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </button>
              </div>
            </div>

            {filteredTrades.length === 0 ? (
              <div className="p-8 text-center text-xs text-ink-muted">
                No simulated trades match this filter. Try relaxing strategy thresholds or expanding to Nifty 500.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-surface border-b border-line text-ink-muted">
                    <tr>
                      <th className="py-2.5 px-4 text-left font-medium">Symbol</th>
                      <th className="py-2.5 px-3 text-left font-medium">Window</th>
                      <th className="py-2.5 px-3 text-left font-medium">Entry / Exit</th>
                      <th className="py-2.5 px-3 text-right font-medium">Entry ₹</th>
                      <th className="py-2.5 px-3 text-right font-medium">Exit ₹</th>
                      <th className="py-2.5 px-3 text-right font-medium">Qty</th>
                      <th className="py-2.5 px-3 text-left font-medium">Exit Reason</th>
                      <th className="py-2.5 px-3 text-right font-medium">R-Mult</th>
                      <th className="py-2.5 px-4 text-right font-medium">Net P&amp;L</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line font-mono tabular-nums">
                    {filteredTrades.map((t) => (
                      <tr key={t.id} className="hover:bg-surface-secondary/40">
                        <td className="py-2.5 px-4 font-sans">
                          <button
                            type="button"
                            onClick={() => onInspectChart(t.symbol)}
                            className="font-semibold text-ink hover:text-primary cursor-pointer"
                          >
                            {t.symbol}
                          </button>
                        </td>
                        <td className="py-2.5 px-3 font-sans text-ink-muted">{t.segment}</td>
                        <td className="py-2.5 px-3 text-ink-muted whitespace-nowrap">
                          {new Date(t.entryTime * 1000).toISOString().slice(0, 10)} →{' '}
                          {new Date(t.exitTime * 1000).toISOString().slice(0, 10)} ({t.holdingBars}d)
                        </td>
                        <td className="py-2.5 px-3 text-right text-ink">{formatINR(t.entryPrice)}</td>
                        <td className="py-2.5 px-3 text-right text-ink">{formatINR(t.exitPrice)}</td>
                        <td className="py-2.5 px-3 text-right text-ink-muted">{t.quantity}</td>
                        <td className="py-2.5 px-3 font-sans text-ink-muted whitespace-nowrap">
                          {t.exitReason}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right ${
                            t.rMultiple >= 0 ? 'text-success' : 'text-danger-ink'
                          }`}
                        >
                          {t.rMultiple >= 0 ? '+' : ''}
                          {t.rMultiple.toFixed(2)}R
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-semibold ${
                            t.netPnl >= 0 ? 'text-success' : 'text-danger-ink'
                          }`}
                        >
                          {t.netPnl >= 0 ? '+' : ''}
                          {formatINR(t.netPnl)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function EquityCurveChart({
  result,
  resolvedTheme,
  darkPalette,
}: {
  result: BacktestResult;
  resolvedTheme: 'light' | 'dark';
  darkPalette: string;
}) {
  const eqRef = useRef<HTMLDivElement>(null);
  const ddRef = useRef<HTMLDivElement>(null);
  const eqChartRef = useRef<IChartApi | null>(null);
  const ddChartRef = useRef<IChartApi | null>(null);
  const [selectedRange, setSelectedRange] = useState<ChartDateRangePreset>(() =>
    getPreferredDateRangePreset()
  );

  const applyRangeWindow = (preset: ChartDateRangePreset) => {
    setSelectedRange(preset);
    const eqChart = eqChartRef.current;
    const ddChart = ddChartRef.current;
    const pts = result.equityCurve;
    if (!eqChart || !ddChart || pts.length === 0) return;

    if (preset === 'MAX') {
      eqChart.timeScale().fitContent();
      ddChart.timeScale().fitContent();
      return;
    }

    const lastTime = pts[pts.length - 1].time;
    const IST_OFFSET = 19_800;
    let cutoffSec: number;
    if (preset === '1D') {
      cutoffSec = Math.floor((lastTime + IST_OFFSET) / 86_400) * 86_400 - IST_OFFSET;
    } else if (preset === 'YTD') {
      const d = new Date((lastTime + IST_OFFSET) * 1000);
      cutoffSec = Math.floor(Date.UTC(d.getUTCFullYear(), 0, 1) / 1000) - IST_OFFSET;
    } else {
      const days = CHART_DATE_RANGE_MAP[preset].lookbackDays ?? 366;
      cutoffSec = lastTime - days * 86_400;
    }

    let startIdx = pts.findIndex((p) => p.time >= cutoffSec);
    if (startIdx < 0) startIdx = 0;
    if (pts.length - startIdx < 5) {
      startIdx = Math.max(0, pts.length - Math.min(pts.length, 10));
    }

    const logicalRange = {
      from: Math.max(-1, startIdx - 1) as Logical,
      to: (pts.length + 1) as Logical,
    };
    eqChart.timeScale().setVisibleLogicalRange(logicalRange);
    ddChart.timeScale().setVisibleLogicalRange(logicalRange);
  };

  useEffect(() => {
    const eqEl = eqRef.current;
    const ddEl = ddRef.current;
    if (!eqEl || !ddEl || result.equityCurve.length === 0) return;

    const isDark = resolvedTheme === 'dark';
    const styles = getComputedStyle(document.documentElement);
    const readVar = (name: string, fallback: string) =>
      styles.getPropertyValue(name).trim() || fallback;

    const bgColor = readVar('--surface', isDark ? '#202A3E' : '#FFFFFF');
    const textColor = readVar('--text-secondary', isDark ? '#9AA9BF' : '#5B6B82');
    const borderColor = readVar('--border', isDark ? '#354059' : '#E0E5EF');
    const gridColor = isDark ? `${borderColor}8C` : 'rgba(224, 229, 239, 0.75)';
    const primaryColor = readVar('--primary', isDark ? '#B7A9F4' : '#6C63B5');
    const upColor = readVar('--success', isDark ? '#8DD6BA' : '#28765C');
    const downColor = readVar('--danger', isDark ? '#E6A3B5' : '#B64E68');

    const lineColor = result.netReturnPct >= 0 ? upColor : downColor;

    const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const formatIstDate = (time: Time): string => {
      if (typeof time !== 'number') return String(time);
      const d = new Date((time + 19_800) * 1000);
      return `${String(d.getUTCDate()).padStart(2, '0')} ${MONTHS_SHORT[d.getUTCMonth()]} '${String(d.getUTCFullYear()).slice(-2)}`;
    };
    const formatIstTick = (time: Time, tickMarkType: TickMarkType): string => {
      if (typeof time !== 'number') return '';
      const d = new Date((time + 19_800) * 1000);
      if (tickMarkType === TickMarkType.Year) return String(d.getUTCFullYear());
      if (tickMarkType === TickMarkType.Month) return MONTHS_SHORT[d.getUTCMonth()];
      return String(d.getUTCDate());
    };

    const eqChart = createChart(eqEl, {
      width: eqEl.clientWidth,
      height: 250,
      layout: {
        background: { type: ColorType.Solid, color: bgColor },
        textColor,
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: 11,
        attributionLogo: false,
      },
      localization: { timeFormatter: formatIstDate },
      grid: { vertLines: { color: gridColor }, horzLines: { color: gridColor } },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor, minimumWidth: 72 },
      timeScale: { borderColor, visible: false, tickMarkFormatter: formatIstTick },
    });

    const area = eqChart.addSeries(AreaSeries, {
      lineColor,
      topColor: `${lineColor}44`,
      bottomColor: `${lineColor}05`,
      lineWidth: 2,
    });
    area.setData(
      result.equityCurve.map((pt) => ({
        time: pt.time as UTCTimestamp,
        value: pt.equity,
      }))
    );

    const ddChart = createChart(ddEl, {
      width: ddEl.clientWidth,
      height: 110,
      layout: {
        background: { type: ColorType.Solid, color: bgColor },
        textColor,
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: 11,
        attributionLogo: false,
      },
      localization: { timeFormatter: formatIstDate },
      grid: { vertLines: { color: gridColor }, horzLines: { color: gridColor } },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor, minimumWidth: 72 },
      timeScale: { borderColor, visible: true, tickMarkFormatter: formatIstTick },
    });

    const ddSeries = ddChart.addSeries(HistogramSeries, {
      color: downColor,
      priceFormat: { type: 'percent' },
    });
    ddSeries.setData(
      result.equityCurve.map((pt) => ({
        time: pt.time as UTCTimestamp,
        value: pt.drawdownPct,
        color: `${downColor}AA`,
      }))
    );

    eqChartRef.current = eqChart;
    ddChartRef.current = ddChart;

    // Fit full equity curve cleanly on mount or apply saved range if shorter than total span
    eqChart.timeScale().fitContent();
    ddChart.timeScale().fitContent();

    let syncing = false;
    eqChart.timeScale().subscribeVisibleLogicalRangeChange((r) => {
      if (!r || syncing) return;
      syncing = true;
      ddChart.timeScale().setVisibleLogicalRange(r);
      syncing = false;
    });
    ddChart.timeScale().subscribeVisibleLogicalRangeChange((r) => {
      if (!r || syncing) return;
      syncing = true;
      eqChart.timeScale().setVisibleLogicalRange(r);
      syncing = false;
    });

    const ro = new ResizeObserver(() => {
      const w = eqEl.clientWidth;
      if (w > 0) {
        eqChart.applyOptions({ width: w });
        ddChart.applyOptions({ width: w });
      }
    });
    ro.observe(eqEl);

    // Keep primaryColor referenced cleanly if needed
    void primaryColor;

    return () => {
      ro.disconnect();
      eqChartRef.current = null;
      ddChartRef.current = null;
      eqChart.remove();
      ddChart.remove();
    };
  }, [result, resolvedTheme, darkPalette]);

  const spanSummary = useMemo(() => {
    const pts = result.equityCurve;
    if (pts.length === 0) return '';
    const first = new Date(pts[0].time * 1000).toISOString().slice(0, 10);
    const last = new Date(pts[pts.length - 1].time * 1000).toISOString().slice(0, 10);
    return `${first} → ${last}`;
  }, [result.equityCurve]);

  return (
    <section className="rounded-xl border border-line bg-surface overflow-hidden">
      <div className="px-5 py-3.5 border-b border-line flex flex-wrap items-center justify-between gap-2 text-xs">
        <div>
          <span className="font-semibold text-ink">
            Portfolio Equity Curve &amp; Drawdown — {result.strategyName} (v{result.strategyVersion})
          </span>
        </div>
        <span className="font-mono tabular-nums text-ink-muted">
          {result.config.mode === 'universe' ? result.config.universe.replace('_', ' ') : result.config.symbol} ·{' '}
          {result.equityCurve.length} trading days
        </span>
      </div>
      <div ref={eqRef} className="w-full" />
      <div className="border-t border-line">
        <div className="px-4 py-1 text-[11px] font-mono text-ink-muted bg-surface-secondary/35">
          Underwater Drawdown (%)
        </div>
        <div ref={ddRef} className="w-full" />
      </div>
      {/* Slim Bottom Date-Range Strip matching all TradeForge charts */}
      <div className="px-3 py-1 border-t border-line bg-surface flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div
          role="group"
          aria-label="Backtest equity curve date range presets"
          className="inline-flex flex-wrap items-center gap-0.5"
        >
          {CHART_DATE_RANGE_PRESETS.map((spec) => (
            <button
              key={spec.id}
              type="button"
              title={`Zoom equity curve to ${spec.label}`}
              onClick={() => applyRangeWindow(spec.id)}
              className={`h-6 px-2 font-mono font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                selectedRange === spec.id
                  ? 'bg-primary-soft text-primary font-semibold'
                  : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
              }`}
            >
              {spec.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 font-mono tabular-nums text-[11px] text-ink-muted">
          {spanSummary && <span>{spanSummary}</span>}
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => applyRangeWindow('MAX')}
            className="font-sans font-semibold text-ink-muted hover:text-primary cursor-pointer"
          >
            auto
          </button>
        </div>
      </div>
    </section>
  );
}

function MetricTile({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub: string;
  tone?: 'success' | 'danger' | 'primary';
}) {
  return (
    <div className="rounded-xl border border-line bg-surface p-3.5">
      <div className="text-[11px] text-ink-muted">{label}</div>
      <div
        className={`mt-1 text-base font-bold font-mono tabular-nums ${
          tone === 'success'
            ? 'text-success'
            : tone === 'danger'
              ? 'text-danger-ink'
              : tone === 'primary'
                ? 'text-primary'
                : 'text-ink'
        }`}
      >
        {value}
      </div>
      <div className="mt-0.5 text-[10.5px] text-ink-muted font-mono tabular-nums truncate">{sub}</div>
    </div>
  );
}
