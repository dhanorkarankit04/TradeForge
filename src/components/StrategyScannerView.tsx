import React, { useEffect, useState } from 'react';
import { History, Play, Scale } from 'lucide-react';
import { loadPageState, savePageState } from '../engine/pageState';
import { formatINR, formatIST } from '../engine/risk';
import { TradeForgeStore } from '../store/useTradeForgeStore';
import { UniverseId } from '../types/tradeforge';

interface StrategyScannerViewProps {
  store: TradeForgeStore;
  onSelectStock: (symbol: string) => void;
  onPlanTrade: (symbol: string, strategyName?: string) => void;
}

export function StrategyScannerView({
  store,
  onSelectStock,
  onPlanTrade,
}: StrategyScannerViewProps) {
  const { strategies, scanRuns, executeScan, isScanning, tableDensity } = store;

  const [selectedStrategyIds, setSelectedStrategyIds] = useState<string[]>(() => {
    const defaultIds = strategies.filter((s) => s.status === 'active').map((s) => s.id);
    const saved = loadPageState<{ selectedStrategyIds: string[] }>('strategy-scanner', {
      selectedStrategyIds: defaultIds,
    }).selectedStrategyIds;
    const valid = saved.filter((id) => strategies.some((s) => s.id === id && s.status !== 'archived'));
    return valid.length > 0 ? valid : defaultIds;
  });
  const [universe, setUniverse] = useState<UniverseId>(
    () =>
      loadPageState<{ universe: UniverseId }>('strategy-scanner', {
        universe: store.workspaceDefaults.scanner.scannerUniverse,
      }).universe
  );
  const [selectedRunId, setSelectedRunId] = useState<string | null>(
    () =>
      loadPageState<{ selectedRunId: string | null }>('strategy-scanner', {
        selectedRunId: null,
      }).selectedRunId
  );

  useEffect(() => {
    savePageState('strategy-scanner', {
      selectedStrategyIds,
      universe,
      selectedRunId,
    });
  }, [selectedStrategyIds, universe, selectedRunId]);

  const activeRun =
    (selectedRunId ? scanRuns.find((r) => r.id === selectedRunId) : scanRuns[0]) ?? null;

  const toggleStrategy = (id: string) => {
    setSelectedStrategyIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleRun = () => {
    const run = executeScan(selectedStrategyIds, universe);
    if (run) setSelectedRunId(run.id);
  };

  const rowPad = tableDensity === 'compact' ? 'py-2' : 'py-3';

  return (
    <div className="space-y-5">
      {/* Scanner Runner Panel */}
      <section className="rounded-xl border border-line bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-ink">Compute-Once Stock Scanning Engine</h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Indicators are computed once per stock and reused across all selected strategies. Matches auto-sync to linked Smart Watchlists.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={universe}
              onChange={(e) => setUniverse(e.target.value as UniverseId)}
              className="h-9 rounded-lg bg-surface-secondary border border-line px-2.5 text-xs text-ink"
            >
              <option value="NIFTY_50">Nifty 50</option>
              <option value="NIFTY_NEXT_50">Nifty Next 50</option>
              <option value="NIFTY_100">Nifty 100</option>
              <option value="NIFTY_200">Nifty 200</option>
              <option value="NIFTY_500">Nifty 500 (Default)</option>
            </select>
            <button
              type="button"
              onClick={handleRun}
              disabled={isScanning || selectedStrategyIds.length === 0}
              className="h-9 px-4 rounded-lg bg-primary text-white text-xs font-semibold flex items-center gap-1.5 hover:opacity-95 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Run Scan ({selectedStrategyIds.length})</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {strategies
            .filter((s) => s.status !== 'archived')
            .map((s) => {
              const checked = selectedStrategyIds.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => toggleStrategy(s.id)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    checked
                      ? 'border-primary bg-primary-soft text-primary'
                      : 'border-line bg-surface-secondary/50 text-ink-muted hover:text-ink'
                  }`}
                >
                  {s.name} <span className="font-mono text-[11px]">v{s.activeVersion}</span>
                </button>
              );
            })}
        </div>
      </section>

      {/* Active Scan Summary + Results + History */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-9 space-y-4">
          {activeRun && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <MetricBox label="Processed" value={`${activeRun.processedStocks}/${activeRun.totalStocks}`} />
              <MetricBox label="Matches" value={String(activeRun.matchingCount)} accent="primary" />
              <MetricBox label="Skipped / Failed" value={`${activeRun.skippedStocks} / ${activeRun.failedStocks}`} />
              <MetricBox label="Duration" value={`${activeRun.durationMs} ms`} />
              <MetricBox label="Completed" value={formatIST(activeRun.completedAtUtc, true).replace(' IST', '')} />
            </div>
          )}

          <div className="rounded-xl border border-line bg-surface overflow-hidden">
            <div className="px-5 py-3.5 border-b border-line flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">
                Scan Match Results ({activeRun?.matches.length ?? 0})
              </h3>
              <span className="text-xs text-ink-muted">Sorted by 0–100 Rule-Alignment Score</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-line bg-surface-secondary/60 text-ink-muted font-medium">
                    <th className="px-4 py-2.5">Symbol &amp; Strategy</th>
                    <th className="px-3 py-2.5 text-right">Entry</th>
                    <th className="px-3 py-2.5 text-right">Suggested SL</th>
                    <th className="px-3 py-2.5 text-right">Target 1</th>
                    <th className="px-3 py-2.5 text-right">RSI / RVOL</th>
                    <th className="px-3 py-2.5 text-right">Score</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {(activeRun?.matches ?? []).map((m) => (
                    <tr
                      key={`${m.symbol}-${m.strategyId}`}
                      className="hover:bg-surface-secondary/50 transition-colors"
                    >
                      <td className={`px-4 ${rowPad}`}>
                        <button
                          type="button"
                          onClick={() => onSelectStock(m.symbol)}
                          className="text-left group cursor-pointer"
                        >
                          <div className="font-semibold text-ink group-hover:text-primary">
                            {m.symbol}{' '}
                            <span className="font-normal text-ink-muted">
                              · {m.strategyName} (v{m.strategyVersion})
                            </span>
                          </div>
                          <div className="text-[11px] text-ink-muted mt-0.5 truncate max-w-md">
                            {m.matchedConditions.slice(0, 2).join(' · ')}
                          </div>
                        </button>
                      </td>
                      <td className={`px-3 ${rowPad} text-right font-mono tabular-nums text-ink`}>
                        {formatINR(m.suggestedEntry)}
                      </td>
                      <td className={`px-3 ${rowPad} text-right font-mono tabular-nums text-danger-ink`}>
                        {formatINR(m.suggestedStopLoss)}
                      </td>
                      <td className={`px-3 ${rowPad} text-right font-mono tabular-nums text-success`}>
                        {formatINR(m.suggestedTarget1)}
                      </td>
                      <td className={`px-3 ${rowPad} text-right font-mono tabular-nums text-ink-muted`}>
                        {m.rsi14?.toFixed(1) ?? '—'} / {m.rvol.toFixed(2)}x
                      </td>
                      <td className={`px-3 ${rowPad} text-right font-mono tabular-nums font-semibold text-primary`}>
                        {m.score.total}/100
                      </td>
                      <td className={`px-4 ${rowPad} text-right`}>
                        <button
                          type="button"
                          onClick={() => onPlanTrade(m.symbol, m.strategyName)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer whitespace-nowrap"
                        >
                          <Scale className="h-3 w-3" /> Plan
                        </button>
                      </td>
                    </tr>
                  ))}
                  {(!activeRun || activeRun.matches.length === 0) && (
                    <tr>
                      <td colSpan={7} className="px-6 py-10 text-center text-ink-muted">
                        No matches found in this scan run.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Scan History Panel */}
        <div className="xl:col-span-3 rounded-xl border border-line bg-surface overflow-hidden">
          <div className="px-4 py-3.5 border-b border-line flex items-center gap-2 text-sm font-semibold text-ink">
            <History className="h-4 w-4 text-primary" />
            <span>Scan History ({scanRuns.length})</span>
          </div>
          <div className="divide-y divide-line max-h-[540px] overflow-y-auto">
            {scanRuns.map((run) => {
              const isSelected = activeRun?.id === run.id;
              return (
                <button
                  key={run.id}
                  type="button"
                  onClick={() => setSelectedRunId(run.id)}
                  className={`w-full px-4 py-3 text-left text-xs transition-colors cursor-pointer ${
                    isSelected ? 'bg-primary-soft/60' : 'hover:bg-surface-secondary/50'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono tabular-nums">
                    <span className="font-semibold text-ink">{run.matchingCount} matches</span>
                    <span className="text-[11px] text-ink-muted">{run.durationMs}ms</span>
                  </div>
                  <div className="text-[11px] text-ink-muted mt-0.5 truncate">
                    {run.universe.replace('_', ' ')} · {run.strategyNames.length} strategies
                  </div>
                  <div className="text-[10.5px] font-mono text-ink-muted mt-1">
                    {formatIST(run.completedAtUtc)}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function MetricBox({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: 'primary';
}) {
  return (
    <div className="rounded-xl border border-line bg-surface p-3.5">
      <div className="text-[11px] text-ink-muted">{label}</div>
      <div
        className={`mt-1 text-base font-bold font-mono tabular-nums truncate ${
          accent === 'primary' ? 'text-primary' : 'text-ink'
        }`}
      >
        {value}
      </div>
    </div>
  );
}
